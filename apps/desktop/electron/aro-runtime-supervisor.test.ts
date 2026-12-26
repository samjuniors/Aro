import assert from 'node:assert/strict'
import type { ChildProcess } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'

import { describe, it } from 'vitest'

import {
  ARO_CLOUD_ID_TOKEN_METHOD,
  type AroRuntimeEventFrame,
  type AroRuntimeServerRequest,
  AroRuntimeWorkerError,
  createAroRuntimeSupervisor
} from './aro-runtime-supervisor'

interface FakeChild extends EventEmitter {
  pid: number
  killed: boolean
  exitCode: number | null
  signalCode: NodeJS.Signals | null
  stdin: PassThrough
  stdout: PassThrough
  stderr: PassThrough
  writtenLines: Record<string, unknown>[]
  kill: () => boolean
  emitLine: (obj: Record<string, unknown>) => void
  crash: (code?: number | null, signal?: NodeJS.Signals | null) => void
}

function createFakeChild(pid = 4242): FakeChild {
  const child = new EventEmitter() as FakeChild
  const stdin = new PassThrough()
  const stdout = new PassThrough()
  const stderr = new PassThrough()
  const writtenLines: Record<string, unknown>[] = []
  let stdinBuf = ''

  stdin.setEncoding('utf8')
  stdin.on('data', (chunk: string) => {
    stdinBuf += chunk
    let nl = stdinBuf.indexOf('\n')

    while (nl >= 0) {
      const line = stdinBuf.slice(0, nl).trim()
      stdinBuf = stdinBuf.slice(nl + 1)

      if (line) {
        writtenLines.push(JSON.parse(line) as Record<string, unknown>)
      }

      nl = stdinBuf.indexOf('\n')
    }
  })

  child.pid = pid
  child.killed = false
  child.exitCode = null
  child.signalCode = null
  child.stdin = stdin
  child.stdout = stdout
  child.stderr = stderr
  child.writtenLines = writtenLines

  child.kill = () => {
    child.killed = true
    child.signalCode = 'SIGTERM'
    child.emit('exit', null, 'SIGTERM')

    return true
  }

  child.emitLine = (obj: Record<string, unknown>) => {
    stdout.write(`${JSON.stringify(obj)}\n`)
  }

  child.crash = (code = 1, signal: NodeJS.Signals | null = null) => {
    child.exitCode = code
    child.signalCode = signal
    child.emit('exit', code, signal)
  }

  stdin.on('finish', () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.exitCode = 0
      child.emit('exit', 0, null)
    }
  })

  return child
}

describe('AroRuntimeSupervisor (direct stdio worker)', () => {
  it('starts no worker for a request that arrives after shutdown', async () => {
    let spawns = 0

    const supervisor = createAroRuntimeSupervisor({
      resolveWorkerSpec: () => ({ command: 'python', cwd: '/' }),
      spawnChild: () => {
        spawns += 1
        const fake = createFakeChild(1000 + spawns)
        queueMicrotask(() => fake.emitLine({ jsonrpc: '2.0', method: 'event', params: { type: 'gateway.ready' } }))

        return fake as unknown as ChildProcess
      }
    })

    await supervisor.start('default')
    await supervisor.shutdown()
    await assert.rejects(supervisor.request('session.list'), { code: 'ARO_WORKER_STOPPED' })
    await assert.rejects(supervisor.start('other'), { code: 'ARO_WORKER_STOPPED' })
    assert.equal(spawns, 1)
  })

  it('starts a direct stdio worker, handles gateway.ready, RPC round-trips, streaming events, and server approvals', async () => {
    const fake = createFakeChild(1001)
    let capturedArgs: string[] = []
    let capturedEnv: NodeJS.ProcessEnv = {}

    const supervisor = createAroRuntimeSupervisor({
      resolveWorkerSpec: () => ({
        command: 'E:\\Aro\\.venv\\Scripts\\python.exe',
        cwd: 'E:\\Aro',
        env: { CUSTOM: '1' }
      }),
      spawnChild: (_cmd, args, opts) => {
        capturedArgs = args
        capturedEnv = opts?.env ?? {}
        queueMicrotask(() => {
          fake.emitLine({
            jsonrpc: '2.0',
            method: 'event',
            params: { type: 'gateway.ready', payload: { replay_epoch: 'epoch-1', change_events: true } }
          })
        })

        return fake as unknown as ChildProcess
      }
    })

    const events: AroRuntimeEventFrame[] = []
    const serverReqs: AroRuntimeServerRequest[] = []
    supervisor.onEvent(e => events.push(e))
    supervisor.onServerRequest(r => serverReqs.push(r))

    const diag = await supervisor.start('default')
    assert.equal(diag.state, 'ready')
    assert.equal(diag.transport, 'direct-stdio')
    assert.equal(diag.pid, 1001)
    assert.equal(diag.replayEpoch, 'epoch-1')
    assert.equal(diag.capabilities.requiresHttpServer, false)
    assert.equal(diag.capabilities.requiresHermesGateway, false)
    assert.deepEqual(capturedArgs, ['-u', '-m', 'tui_gateway.entry'])
    assert.equal(capturedEnv.ARO_OPTIONAL_GATEWAYS, '1')
    assert.equal(capturedEnv.PYTHONUNBUFFERED, '1')

    // RPC round-trip over stdin/stdout JSON-RPC 2.0
    const reqPromise = supervisor.request<{ sessions: string[] }>('sessions.list', { limit: 10 })
    await new Promise(resolve => setImmediate(resolve))

    const sent = fake.writtenLines.at(-1)
    assert.equal(sent?.method, 'sessions.list')
    fake.emitLine({ jsonrpc: '2.0', id: sent?.id, result: { sessions: ['s1'] } })

    const result = await reqPromise
    assert.deepEqual(result, { sessions: ['s1'] })

    // Streaming delta event forwarding
    fake.emitLine({
      jsonrpc: '2.0',
      method: 'event',
      params: { type: 'stream.delta', payload: { session_id: 's1', delta: 'hello' } }
    })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(
      events.some(e => e.type === 'stream.delta' && e.payload.delta === 'hello'),
      true
    )

    // Interactive server->client approval request & response
    fake.emitLine({
      jsonrpc: '2.0',
      id: 'srv-approval-1',
      method: 'approval.request',
      params: { tool: 'terminal', command: 'dir' }
    })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(serverReqs.length, 1)
    assert.equal(serverReqs[0].method, 'approval.request')

    const responded = supervisor.respondToServerRequest('srv-approval-1', { result: { approved: true } })
    assert.equal(responded, true)
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(fake.writtenLines.at(-1), {
      jsonrpc: '2.0',
      id: 'srv-approval-1',
      result: { approved: true }
    })

    await supervisor.stopAll()
    assert.equal(supervisor.getDiagnostics().state, 'stopped')
  })

  it('closes only still-open turns with a recoverable error frame when the worker dies', async () => {
    const spawned: FakeChild[] = []

    const supervisor = createAroRuntimeSupervisor({
      restartBackoffMs: 10_000,
      resolveWorkerSpec: () => ({ command: 'python', cwd: '.' }),
      spawnChild: () => {
        const fake = createFakeChild(5000 + spawned.length)
        spawned.push(fake)
        queueMicrotask(() =>
          fake.emitLine({ jsonrpc: '2.0', method: 'event', params: { type: 'gateway.ready', payload: {} } })
        )

        return fake as unknown as ChildProcess
      }
    })

    const events: AroRuntimeEventFrame[] = []
    supervisor.onEvent(frame => void events.push(frame))
    await supervisor.start('default')

    const event = (type: string, session_id: string) =>
      spawned[0].emitLine({ jsonrpc: '2.0', method: 'event', params: { type, session_id, payload: {} } })

    event('message.start', 'live')
    event('message.start', 'done')
    event('message.complete', 'done')
    await new Promise(resolve => setTimeout(resolve, 20))
    events.length = 0

    spawned[0].crash(1)

    const closed = events.filter(frame => frame.type === 'message.complete')
    assert.deepEqual(
      closed.map(frame => frame.sessionId),
      ['live']
    )
    assert.equal(closed[0].payload.status, 'error')
    assert.equal(closed[0].payload.recoverable, true)
    assert.match(String(closed[0].payload.error), /exited unexpectedly/)
    await supervisor.stopAll()
  })

  it('answers the cloud ID-token request in main for the worker profile only, never via the renderer', async () => {
    const asked: string[] = []
    const children: FakeChild[] = []

    const supervisor = createAroRuntimeSupervisor({
      resolveWorkerSpec: () => ({ command: 'python', cwd: '.' }),
      resolveCloudIdToken: async profile => {
        asked.push(profile)

        return profile === 'work' ? { idToken: 'id-token-for-work', gatewayOrigin: 'https://gw.example' } : null
      },
      spawnChild: () => {
        const fake = createFakeChild(7000 + children.length)
        children.push(fake)
        queueMicrotask(() =>
          fake.emitLine({ jsonrpc: '2.0', method: 'event', params: { type: 'gateway.ready', payload: {} } })
        )

        return fake as unknown as ChildProcess
      }
    })

    const forwarded: AroRuntimeServerRequest[] = []
    supervisor.onServerRequest(req => void forwarded.push(req))
    await supervisor.start('work')
    await supervisor.start('default')
    const [work, other] = children
    const settle = () => new Promise(resolve => setTimeout(resolve, 20))

    // A request naming another profile still gets the worker's own token.
    work.emitLine({ jsonrpc: '2.0', id: 'w1', method: ARO_CLOUD_ID_TOKEN_METHOD, params: { profile: 'default' } })
    other.emitLine({ jsonrpc: '2.0', id: 'd1', method: ARO_CLOUD_ID_TOKEN_METHOD, params: { profile: 'work' } })
    await settle()

    assert.deepEqual(asked, ['work', 'default'])
    assert.deepEqual(
      work.writtenLines.find(line => line.id === 'w1'),
      { jsonrpc: '2.0', id: 'w1', result: { id_token: 'id-token-for-work', gateway_origin: 'https://gw.example' } }
    )
    const signedOut = other.writtenLines.find(line => line.id === 'd1') as {
      error?: { code: number }
      result?: unknown
    }
    assert.equal(signedOut.error?.code, 4401)
    assert.equal(signedOut.result, undefined)
    assert.equal(forwarded.length, 0, 'token requests never reach renderer listeners')
    await supervisor.stopAll()
  })

  it('rejects the cloud ID-token request when the app has no OLYQA Cloud sign-in', async () => {
    const fake = createFakeChild(7100)

    const supervisor = createAroRuntimeSupervisor({
      resolveWorkerSpec: () => ({ command: 'python', cwd: '.' }),
      spawnChild: () => {
        queueMicrotask(() =>
          fake.emitLine({ jsonrpc: '2.0', method: 'event', params: { type: 'gateway.ready', payload: {} } })
        )

        return fake as unknown as ChildProcess
      }
    })

    await supervisor.start('default')
    fake.emitLine({ jsonrpc: '2.0', id: 9, method: ARO_CLOUD_ID_TOKEN_METHOD, params: {} })
    await new Promise(resolve => setTimeout(resolve, 20))
    assert.equal((fake.writtenLines.find(line => line.id === 9) as { error?: { code: number } }).error?.code, 4404)
    await supervisor.stopAll()
  })

  it('transitions cleanly to unavailable when Python runtime cannot be resolved', async () => {
    const supervisor = createAroRuntimeSupervisor({
      resolveWorkerSpec: () => null
    })

    await assert.rejects(
      () => supervisor.start('default'),
      (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_RUNTIME_MISSING_PYTHON'
    )
    assert.equal(supervisor.getDiagnostics().state, 'unavailable')
    assert.match(supervisor.getDiagnostics().lastError ?? '', /Python runtime unavailable/i)
  })

  it('bounds automatic crash restarts, surfaces stderr diagnostics, and recovers on explicit restart()', async () => {
    const spawned: FakeChild[] = []

    const supervisor = createAroRuntimeSupervisor({
      maxAutoRestarts: 2,
      restartBackoffMs: 10,
      resolveWorkerSpec: () => ({
        command: 'python',
        cwd: '.'
      }),
      spawnChild: () => {
        const fake = createFakeChild(2000 + spawned.length)
        spawned.push(fake)
        queueMicrotask(() => {
          fake.emitLine({
            jsonrpc: '2.0',
            method: 'event',
            params: { type: 'gateway.ready', payload: { replay_epoch: `ep-${spawned.length}` } }
          })
        })

        return fake as unknown as ChildProcess
      }
    })

    await supervisor.start('default')
    assert.equal(spawned.length, 1)

    // Crash #1 -> auto-restart #1
    spawned[0].stderr.write('Traceback: simulated crash 1\n')
    spawned[0].crash(1)
    await new Promise(resolve => setTimeout(resolve, 40))
    assert.equal(spawned.length, 2)
    assert.equal(supervisor.getDiagnostics().state, 'ready')
    assert.equal(supervisor.getDiagnostics().restartCount, 1)

    // Crash #2 -> auto-restart #2
    spawned[1].crash(1)
    await new Promise(resolve => setTimeout(resolve, 60))
    assert.equal(spawned.length, 3)
    assert.equal(supervisor.getDiagnostics().restartCount, 2)

    // Crash #3 -> exceeds maxAutoRestarts=2, settles in 'crashed' without infinite loop
    spawned[2].crash(137)
    await new Promise(resolve => setTimeout(resolve, 40))
    assert.equal(spawned.length, 3)
    assert.equal(supervisor.getDiagnostics().state, 'crashed')
    assert.equal(supervisor.getDiagnostics().lastExitCode, 137)
    assert.equal(
      supervisor.getDiagnostics().recentStderr.some(l => l.includes('simulated crash 1')),
      true
    )

    // Explicit manual restart resets budget and brings worker back cleanly
    const recovered = await supervisor.restart('default')
    assert.equal(recovered.state, 'ready')
    assert.equal(recovered.restartCount, 0)
    assert.equal(spawned.length, 4)

    await supervisor.stopAll()
  })

  it('switches preferred local transport mode cleanly between direct-stdio and hermes-serve', () => {
    const supervisor = createAroRuntimeSupervisor({
      initialTransport: 'hermes-serve',
      resolveWorkerSpec: () => null
    })

    assert.equal(supervisor.getTransportMode(), 'hermes-serve')
    assert.equal(supervisor.setTransportMode('direct-stdio'), 'direct-stdio')
    assert.equal(supervisor.getDiagnostics().preferredLocalTransport, 'direct-stdio')
    assert.equal(supervisor.setTransportMode('hermes-serve'), 'hermes-serve')
  })

  it('rejects invalid and path-traversal profile names (B1)', async () => {
    const supervisor = createAroRuntimeSupervisor({
      resolveWorkerSpec: () => ({ command: 'python', cwd: '.' })
    })

    for (const bad of ['../escape', '..\\escape', 'a/b', '.hidden', 'space name']) {
      await assert.rejects(
        () => supervisor.start(bad),
        (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_INVALID_PROFILE'
      )
      assert.throws(
        () => supervisor.getDiagnostics(bad),
        (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_INVALID_PROFILE'
      )
    }
  })

  it('coalesces concurrent start() calls and prevents spawn if stop() occurs during spec resolution (B3)', async () => {
    let spawnCount = 0
    let releaseSpec: ((spec: { command: string; cwd: string }) => void) | null = null

    const supervisor = createAroRuntimeSupervisor({
      resolveWorkerSpec: () =>
        new Promise(resolve => {
          releaseSpec = resolve
        }),
      spawnChild: () => {
        spawnCount++
        const fake = createFakeChild(3000 + spawnCount)
        queueMicrotask(() => {
          fake.emitLine({
            jsonrpc: '2.0',
            method: 'event',
            params: { type: 'gateway.ready', payload: { replay_epoch: 'ep-single' } }
          })
        })

        return fake as unknown as ChildProcess
      }
    })

    // Two concurrent starts must share one single-flight promise and spawn once.
    const p1 = supervisor.start('work')
    const p2 = supervisor.start('work')
    assert.equal(p1, p2)
    await new Promise(resolve => setImmediate(resolve))
    releaseSpec!({ command: 'python', cwd: '.' })
    const [d1, d2] = await Promise.all([p1, p2])
    assert.equal(spawnCount, 1)
    assert.equal(d1.state, 'ready')
    assert.equal(d2.state, 'ready')
    assert.deepEqual(supervisor.getActivePids(), [3001])

    await supervisor.stop('work')
    assert.deepEqual(supervisor.getActivePids(), [])

    // Calling stop() while resolveWorkerSpec is pending must prevent spawning.
    releaseSpec = null
    const p3 = supervisor.start('work')
    await new Promise(resolve => setImmediate(resolve))
    const stopPromise = supervisor.stop('work')
    releaseSpec!({ command: 'python', cwd: '.' })
    await stopPromise
    await assert.rejects(
      () => p3,
      (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_WORKER_STOPPED'
    )
    assert.equal(spawnCount, 1)
  })

  it('handles stdin EPIPE without crashing and rejects on stdout buffer overflow (B5, M1)', async () => {
    let activeFake: FakeChild | null = null
    const killedPids: number[] = []

    const supervisor = createAroRuntimeSupervisor({
      maxStdoutBufferBytes: 256,
      forceKillProcessTree: pid => killedPids.push(pid),
      resolveWorkerSpec: () => ({ command: 'python', cwd: '.' }),
      spawnChild: () => {
        activeFake = createFakeChild(4001)
        queueMicrotask(() => {
          activeFake!.emitLine({
            jsonrpc: '2.0',
            method: 'event',
            params: { type: 'gateway.ready', payload: { replay_epoch: 'ep-epipe' } }
          })
        })

        return activeFake as unknown as ChildProcess
      }
    })

    await supervisor.start('default')
    // Emitting an async EPIPE on stdin must not raise an uncaught exception.
    activeFake!.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }))

    // Exceeding maxStdoutBufferBytes without a newline must terminate the worker cleanly.
    const pendingRpc = supervisor.request('slow.op', {}, { timeoutMs: 5_000 })
    activeFake!.stdout.write('x'.repeat(512))

    await assert.rejects(
      () => pendingRpc,
      (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_STDOUT_BUFFER_OVERFLOW'
    )
    assert.equal(supervisor.getDiagnostics().state, 'crashed')
    assert.match(supervisor.getDiagnostics().lastError ?? '', /stdout buffer limit/i)

    await supervisor.stopAll()
  })

  it('blocks a racing start until the in-flight stop has completed cleanup', async () => {
    const spawned: FakeChild[] = []
    let racedStart: Promise<unknown> | null = null
    let observedStoppedDuringStop = false

    const supervisor = createAroRuntimeSupervisor({
      shutdownGraceMs: 0,
      forceKillProcessTree: pid => {
        const child = spawned.find(candidate => candidate.pid === pid)

        if (child) {
          setTimeout(() => {
            Reflect.set(child, 'exitCode', 0)
            Reflect.set(child, 'signalCode', null)
            child.emit('exit', 0, null)
          }, 10)
        }
      },
      resolveWorkerSpec: () => ({ command: 'python', cwd: '.' }),
      spawnChild: (_command, _args, _options) => {
        const child = createFakeChild(8200 + spawned.length)
        child.stdin.end = () => child.stdin
        spawned.push(child)
        queueMicrotask(() => {
          child.emitLine({
            jsonrpc: '2.0',
            method: 'event',
            params: { type: 'gateway.ready', payload: {} }
          })
        })

        return child as unknown as ChildProcess
      }
    })

    supervisor.onStatusChange(diagnostics => {
      if (diagnostics.state === 'stopped' && !observedStoppedDuringStop) {
        observedStoppedDuringStop = true
        racedStart = supervisor.start('default')
      }
    })

    await supervisor.start('default')
    await supervisor.stop('default')

    assert.equal(observedStoppedDuringStop, true)
    assert.ok(racedStart)
    await assert.rejects(
      () => racedStart!,
      (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_WORKER_STOP_IN_PROGRESS'
    )
    assert.equal(spawned.length, 1)
    assert.equal(supervisor.getDiagnostics().state, 'stopped')

    // The barrier is released only after stop() settles.
    await supervisor.start('default')
    assert.equal(spawned.length, 2)
    await supervisor.stopAll()
  })

  it('retains child ownership and blocks replacement when shutdown cannot be verified', async () => {
    const spawned: FakeChild[] = []

    const supervisor = createAroRuntimeSupervisor({
      shutdownGraceMs: 0,
      forceKillProcessTree: () => {
        // Simulate taskkill failing to prove that the process exited.
      },
      resolveWorkerSpec: () => ({ command: 'python', cwd: '.' }),
      spawnChild: () => {
        const fake = createFakeChild(8101)
        fake.stdin.end = () => fake.stdin
        spawned.push(fake)
        queueMicrotask(() => {
          fake.emitLine({
            jsonrpc: '2.0',
            method: 'event',
            params: { type: 'gateway.ready', payload: {} }
          })
        })

        return fake as unknown as ChildProcess
      }
    })

    await supervisor.start('default')
    const child = spawned[0]
    const processChild = child as unknown as ChildProcess
    Object.defineProperty(processChild, 'exitCode', { value: null, writable: true, configurable: true })
    Object.defineProperty(processChild, 'signalCode', { value: null, writable: true, configurable: true })

    // Simulate a worker that ignores stdin EOF; the normal fake-child fixture
    // exits gracefully on EOF, which would bypass the failed tree-kill path.
    child.stdin.removeAllListeners('finish')
    // POSIX stops with SIGTERM rather than the tree kill, so the worker must ignore that too.
    child.kill = () => true

    await assert.rejects(
      () => supervisor.stop('default'),
      (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_WORKER_STOP_FAILED'
    )
    assert.equal(supervisor.getDiagnostics().state, 'unavailable')
    assert.equal(supervisor.getDiagnostics().pid, child.pid)

    await assert.rejects(
      () => supervisor.start('default'),
      (err: unknown) => err instanceof AroRuntimeWorkerError && err.code === 'ARO_WORKER_STOP_FAILED'
    )
    assert.equal(spawned.length, 1)

    Reflect.set(processChild, 'signalCode', 'SIGKILL')
    child.emit('exit', null, 'SIGKILL')
    assert.equal(supervisor.getDiagnostics().state, 'stopped')
    assert.equal(supervisor.getDiagnostics().pid, null)
  })
})
