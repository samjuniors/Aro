/**
 * OLYQA Runtime Supervisor — Electron main-process owner for direct stdio agent
 * workers (`python -u -m tui_gateway.entry`), crash recovery, diagnostics, and
 * transport mode selection.
 *
 * Architecture:
 *   Renderer -> preload IPC (`aro:runtime:*`) -> AroRuntimeSupervisor -> stdio JSON-RPC 2.0 worker
 *
 * No HTTP server, no WebSocket port binding, and no Hermes Gateway required
 * for local agent execution. Keeps `hermes-serve` available as a switchable
 * compatibility transport until full cutover acceptance is complete.
 */

import { type ChildProcess, execFileSync, spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'

import {
  type AroRuntimeLaunchPlan,
  createDirectStdioDesktopAdapter,
  type OptionalGatewayPolicy,
  resolveAroRuntimeTransportMode
} from './aro-runtime-adapter'
import type { AroRuntimeDiagnostics, AroWorkerState } from './aro-runtime-types'
import { stopBackendChild, waitForBackendExit } from './backend-child'
import {
  answerProviderKeyRequest,
  isProviderKeyPipeId,
  PROVIDER_KEY_PIPE_ARG,
  PROVIDER_KEY_PIPE_METHOD
} from './provider-key-pipe'
import { hiddenWindowsChildOptions } from './windows-child-options'

export type { AroRuntimeDiagnostics, AroWorkerState }

export interface AroRuntimeEventFrame {
  type: string
  payload: Record<string, unknown>
  profile: string
  sessionId?: string
  seq?: number
}

export interface AroRuntimeServerRequest {
  id: number | string
  method: string
  params: Record<string, unknown>
  profile: string
}

export interface AroRuntimeWorkerSpec {
  command: string
  baseArgs?: string[]
  cwd: string
  env?: NodeJS.ProcessEnv
  gatewayPolicy?: OptionalGatewayPolicy
  /** Trusted main-only, profile-bound reader. Never populated from renderer IPC. */
  readProviderKey?: (slot: string) => string | null
}

/** Worker → main request for the profile's OLYQA Cloud ID token (ADR-0032). */
export const ARO_CLOUD_ID_TOKEN_METHOD = 'aro.cloud.id_token'

export interface AroRuntimeSupervisorOptions {
  /** Resolve the Python executable + environment for a profile. Return null if unavailable. */
  resolveWorkerSpec: (profile: string) => AroRuntimeWorkerSpec | null | Promise<AroRuntimeWorkerSpec | null>
  /** Injectable spawn for unit tests (defaults to node:child_process.spawn). */
  spawnChild?: (command: string, args: string[], options: Parameters<typeof spawn>[2]) => ChildProcess
  /** Initial preferred local transport (defaults to ARO_RUNTIME_TRANSPORT or hermes-serve). */
  initialTransport?: 'direct-stdio' | 'hermes-serve'
  /** Timeout waiting for the worker's initial `gateway.ready` notification. */
  readyTimeoutMs?: number
  /** Default RPC request timeout. */
  requestTimeoutMs?: number
  /** Maximum automatic restarts allowed within `crashWindowMs`. */
  maxAutoRestarts?: number
  /** Sliding window in ms for counting crashes against `maxAutoRestarts`. */
  crashWindowMs?: number
  /** Base backoff delay before an automatic restart. */
  restartBackoffMs?: number
  /**
   * Fresh OLYQA Cloud ID token for a profile, or null when it is not signed in.
   * Answers the worker's `aro.cloud.id_token` request inside main: the token
   * never passes through the renderer (ADR-0032).
   */
  resolveCloudIdToken?: (profile: string) => Promise<{ idToken: string; gatewayOrigin: string } | null>
  /** Graceful wait after closing stdin before sending SIGTERM/kill. */
  shutdownGraceMs?: number
  /** Hard upper bound on unread stdout line buffer bytes (default 16 MiB). */
  maxStdoutBufferBytes?: number
  /** Injectable Windows process-tree kill (defaults to taskkill /T /F). */
  forceKillProcessTree?: (pid: number) => void
  /** Optional log sink for main-process diagnostics. */
  rememberLog?: (line: string) => void
}

export class AroRuntimeWorkerError extends Error {
  readonly code: number | string
  readonly data?: unknown

  constructor(message: string, code: number | string = 'ARO_RUNTIME_ERROR', data?: unknown) {
    super(message)
    this.name = 'AroRuntimeWorkerError'
    this.code = code
    this.data = data
  }
}

interface PendingRpc {
  method: string
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

interface ManagedWorker {
  profile: string
  state: AroWorkerState
  child: ChildProcess | null
  launchPlan: AroRuntimeLaunchPlan | null
  stdoutBuffer: string
  stderrLines: string[]
  pending: Map<number, PendingRpc>
  /** Runtime session ids with a started, not yet completed turn (closed on worker death). */
  openTurns: Set<string>
  nextId: number
  startedAt: number | null
  replayEpoch: string | null
  restartCount: number
  crashTimestamps: number[]
  restartTimer: NodeJS.Timeout | null
  readyTimer: NodeJS.Timeout | null
  startPromise: Promise<AroRuntimeDiagnostics> | null
  /** In-flight stop owns the lifecycle until exit is confirmed and cleanup completes. */
  stopPromise: Promise<void> | null
  resolveReady: ((diag: AroRuntimeDiagnostics) => void) | null
  rejectReady: ((err: Error) => void) | null
  stopping: boolean
  lastError: string | null
  lastExitCode: number | null
  lastExitSignal: string | null
}

const DEFAULT_READY_TIMEOUT_MS = 20_000
const DEFAULT_REQUEST_TIMEOUT_MS = 60_000
const DEFAULT_MAX_AUTO_RESTARTS = 3
const DEFAULT_CRASH_WINDOW_MS = 60_000
const DEFAULT_RESTART_BACKOFF_MS = 750
const DEFAULT_SHUTDOWN_GRACE_MS = 1_500
const DEFAULT_MAX_STDOUT_BUFFER_BYTES = 16 * 1024 * 1024
const MAX_STDERR_LINES = 80
const MAX_TIMER_MS = 2_147_483_647
const MIN_REQUEST_TIMEOUT_MS = 100

/** Same safe identifier rule as DESKTOP_PROFILE_NAME_RE (blocks path traversal). */
export const ARO_PROFILE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

export function isValidAroProfileName(profile: string): boolean {
  return profile === 'default' || ARO_PROFILE_NAME_RE.test(profile)
}

function defaultForceKillProcessTree(pid: number): void {
  if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) {
    return
  }

  execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], hiddenWindowsChildOptions({ stdio: 'ignore' }))
}

export interface AroRuntimeSupervisor {
  start(profile?: string): Promise<AroRuntimeDiagnostics>
  stop(profile?: string): Promise<void>
  stopAll(): Promise<void>
  /** Stop every worker for app quit; no later request can start one again. */
  shutdown(): Promise<void>
  restart(profile?: string): Promise<AroRuntimeDiagnostics>
  request<T = unknown>(
    method: string,
    params?: Record<string, unknown>,
    opts?: { profile?: string; timeoutMs?: number }
  ): Promise<T>
  respondToServerRequest(
    id: number | string,
    response: { result?: unknown; error?: { code: number; message: string; data?: unknown } },
    profile?: string
  ): boolean
  getDiagnostics(profile?: string): AroRuntimeDiagnostics
  getActivePids(): number[]
  getTransportMode(): 'direct-stdio' | 'hermes-serve'
  setTransportMode(mode: 'direct-stdio' | 'hermes-serve'): 'direct-stdio' | 'hermes-serve'
  onEvent(listener: (event: AroRuntimeEventFrame) => void): () => void
  onServerRequest(listener: (req: AroRuntimeServerRequest) => void): () => void
  onStatusChange(listener: (diagnostics: AroRuntimeDiagnostics) => void): () => void
}

function normProfile(profile?: string): string {
  if (profile === undefined || profile === null || profile === '') {
    return 'default'
  }

  if (typeof profile !== 'string') {
    throw new AroRuntimeWorkerError('Invalid profile name: expected a string.', 'ARO_INVALID_PROFILE')
  }

  const trimmed = profile.trim()

  if (!trimmed) {
    return 'default'
  }

  if (!isValidAroProfileName(trimmed)) {
    throw new AroRuntimeWorkerError(
      `Invalid profile name "${trimmed}". Profile names must match ${ARO_PROFILE_NAME_RE.source}.`,
      'ARO_INVALID_PROFILE'
    )
  }

  return trimmed
}

export function createAroRuntimeSupervisor(options: AroRuntimeSupervisorOptions): AroRuntimeSupervisor {
  const adapter = createDirectStdioDesktopAdapter()
  const spawnChild = options.spawnChild ?? spawn
  const readyTimeoutMs = options.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS
  const defaultRequestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS
  const maxAutoRestarts = options.maxAutoRestarts ?? DEFAULT_MAX_AUTO_RESTARTS
  const crashWindowMs = options.crashWindowMs ?? DEFAULT_CRASH_WINDOW_MS
  const restartBackoffMs = options.restartBackoffMs ?? DEFAULT_RESTART_BACKOFF_MS
  const shutdownGraceMs = options.shutdownGraceMs ?? DEFAULT_SHUTDOWN_GRACE_MS
  let shuttingDown = false
  const maxStdoutBufferBytes = options.maxStdoutBufferBytes ?? DEFAULT_MAX_STDOUT_BUFFER_BYTES
  const forceKillTree = options.forceKillProcessTree ?? defaultForceKillProcessTree
  const log = (msg: string) => options.rememberLog?.(`[aro-runtime] ${msg}`)

  let preferredLocalTransport: 'direct-stdio' | 'hermes-serve' =
    options.initialTransport ?? resolveAroRuntimeTransportMode()

  const emitter = new EventEmitter()
  const workers = new Map<string, ManagedWorker>()

  function getOrCreateWorker(profileRaw?: string): ManagedWorker {
    const profile = normProfile(profileRaw)
    let worker = workers.get(profile)

    if (!worker) {
      worker = {
        profile,
        state: 'stopped',
        child: null,
        launchPlan: null,
        stdoutBuffer: '',
        stderrLines: [],
        pending: new Map(),
        openTurns: new Set(),
        nextId: 1,
        startedAt: null,
        replayEpoch: null,
        restartCount: 0,
        crashTimestamps: [],
        restartTimer: null,
        readyTimer: null,
        startPromise: null,
        stopPromise: null,
        resolveReady: null,
        rejectReady: null,
        stopping: false,
        lastError: null,
        lastExitCode: null,
        lastExitSignal: null
      }
      workers.set(profile, worker)
    }

    return worker
  }

  function snapshot(worker: ManagedWorker): AroRuntimeDiagnostics {
    return {
      state: worker.state,
      transport: 'direct-stdio',
      preferredLocalTransport,
      profile: worker.profile,
      pid: worker.child?.pid ?? null,
      startedAt: worker.startedAt,
      replayEpoch: worker.replayEpoch,
      restartCount: worker.restartCount,
      maxAutoRestarts,
      lastError: worker.lastError,
      lastExitCode: worker.lastExitCode,
      lastExitSignal: worker.lastExitSignal,
      recentStderr: [...worker.stderrLines],
      capabilities: worker.launchPlan?.capabilities ?? adapter.capabilities
    }
  }

  function setState(worker: ManagedWorker, nextState: AroWorkerState, error?: string | null) {
    worker.state = nextState

    if (error !== undefined) {
      worker.lastError = error
    }

    emitter.emit('status', snapshot(worker))
  }

  function pushStderr(worker: ManagedWorker, chunk: string) {
    for (const rawLine of chunk.split(/\r?\n/)) {
      const line = rawLine.trimEnd()

      if (!line) {
        continue
      }

      worker.stderrLines.push(line)

      if (worker.stderrLines.length > MAX_STDERR_LINES) {
        worker.stderrLines.shift()
      }
    }
  }

  function rejectAllPending(worker: ManagedWorker, error: Error) {
    for (const [, entry] of worker.pending) {
      clearTimeout(entry.timer)
      entry.reject(error)
    }

    worker.pending.clear()
  }

  function clearTimers(worker: ManagedWorker) {
    if (worker.readyTimer) {
      clearTimeout(worker.readyTimer)
      worker.readyTimer = null
    }

    if (worker.restartTimer) {
      clearTimeout(worker.restartTimer)
      worker.restartTimer = null
    }
  }

  function writeFrame(worker: ManagedWorker, frame: Record<string, unknown>): boolean {
    const stdin = worker.child?.stdin

    if (!stdin || stdin.destroyed || !stdin.writable) {
      return false
    }

    try {
      stdin.write(`${JSON.stringify(frame)}\n`)

      return true
    } catch (err) {
      log(`stdin write failed (profile=${worker.profile}): ${err instanceof Error ? err.message : String(err)}`)

      return false
    }
  }

  function handleStdoutFrame(worker: ManagedWorker, frame: Record<string, unknown>) {
    const hasId = frame.id !== undefined && frame.id !== null
    const method = typeof frame.method === 'string' ? frame.method : null

    // 1. JSON-RPC response to a request we sent
    if (hasId && !method) {
      const numericId = typeof frame.id === 'number' ? frame.id : Number(frame.id)
      const pending = worker.pending.get(numericId)

      if (!pending) {
        return
      }

      worker.pending.delete(numericId)
      clearTimeout(pending.timer)

      if (frame.error && typeof frame.error === 'object') {
        const errObj = frame.error as { code?: number; message?: string; data?: unknown }
        pending.reject(
          new AroRuntimeWorkerError(
            errObj.message || `RPC ${pending.method} failed`,
            errObj.code ?? -32000,
            errObj.data
          )
        )
      } else {
        pending.resolve(frame.result)
      }

      return
    }

    // 2. Server-to-client RPC request (e.g. approval / clarify / desktop UI tool)
    if (hasId && method) {
      const params =
        frame.params && typeof frame.params === 'object' && !Array.isArray(frame.params)
          ? (frame.params as Record<string, unknown>)
          : {}

      if (method === ARO_CLOUD_ID_TOKEN_METHOD) {
        answerCloudIdToken(worker, frame.id as number | string)

        return
      }

      emitter.emit('server-request', {
        id: frame.id as number | string,
        method,
        params,
        profile: worker.profile
      } satisfies AroRuntimeServerRequest)

      return
    }

    // 3. Notification (`method === 'event'` from tui_gateway)
    if (method === 'event' && frame.params && typeof frame.params === 'object') {
      const params = frame.params as {
        type?: unknown
        payload?: unknown
        session_id?: unknown
        seq?: unknown
      }

      const eventType = typeof params.type === 'string' ? params.type : ''

      const payload =
        params.payload && typeof params.payload === 'object' && !Array.isArray(params.payload)
          ? (params.payload as Record<string, unknown>)
          : {}

      const rawSessionId =
        typeof params.session_id === 'string'
          ? params.session_id
          : typeof payload.session_id === 'string'
            ? (payload.session_id as string)
            : undefined

      const rawSeq = typeof params.seq === 'number' ? params.seq : undefined

      if (eventType === 'gateway.ready') {
        worker.replayEpoch = typeof payload.replay_epoch === 'string' ? payload.replay_epoch : null

        if (worker.readyTimer) {
          clearTimeout(worker.readyTimer)
          worker.readyTimer = null
        }

        if (worker.state !== 'ready') {
          // The native boot's counterpart of the classic "backend is ready" line:
          // support logs and the install/update E2E read it from desktop.log.
          log(`worker ready (profile=${worker.profile}, pid=${worker.child?.pid ?? 'unknown'})`)
        }

        setState(worker, 'ready', null)

        if (worker.resolveReady) {
          const resolve = worker.resolveReady
          worker.resolveReady = null
          worker.rejectReady = null
          worker.startPromise = null
          resolve(snapshot(worker))
        }
      }

      if (rawSessionId && eventType === 'message.start') {
        worker.openTurns.add(rawSessionId)
      } else if (rawSessionId && eventType === 'message.complete') {
        worker.openTurns.delete(rawSessionId)
      }

      if (eventType) {
        emitter.emit('event', {
          type: eventType,
          payload,
          profile: worker.profile,
          sessionId: rawSessionId,
          seq: rawSeq
        } satisfies AroRuntimeEventFrame)
      }
    }
  }

  /**
   * A dead worker can never send its turns' terminal frame, so the renderer
   * would show them running forever. Close each with the same shape the
   * backend uses for a failed turn (status "error", recoverable).
   */
  function failOpenTurns(worker: ManagedWorker, reason: string) {
    for (const sessionId of worker.openTurns) {
      emitter.emit('event', {
        type: 'message.complete',
        payload: {
          session_id: sessionId,
          status: 'error',
          error: reason,
          text: reason,
          recoverable: true,
          error_surface: { layer: 'runtime', code: 'worker_exited', retryable: true }
        },
        profile: worker.profile,
        sessionId
      } satisfies AroRuntimeEventFrame)
    }

    worker.openTurns.clear()
  }

  /**
   * The token is always for the worker's own profile: a request cannot name
   * another profile. Errors carry no token material.
   */
  function answerCloudIdToken(worker: ManagedWorker, id: number | string) {
    const reply = (response: Record<string, unknown>) => {
      if (worker.child) {
        writeFrame(worker, { jsonrpc: '2.0', id, ...response })
      }
    }

    if (!options.resolveCloudIdToken) {
      reply({ error: { code: 4404, message: 'OLYQA Cloud sign-in is not available in this app.' } })

      return
    }

    options
      .resolveCloudIdToken(worker.profile)
      .then(token =>
        reply(
          token
            ? { result: { id_token: token.idToken, gateway_origin: token.gatewayOrigin } }
            : {
                error: {
                  code: 4401,
                  message: `Sign in to OLYQA Cloud for profile "${worker.profile}" to use this model.`
                }
              }
        )
      )
      .catch(() => reply({ error: { code: 5001, message: 'Could not refresh the OLYQA Cloud sign-in.' } }))
  }

  function handleUnexpectedExit(worker: ManagedWorker, code: number | null, signal: NodeJS.Signals | null) {
    const reason = signal
      ? `OLYQA agent worker (${worker.profile}) terminated by signal ${signal}`
      : `OLYQA agent worker (${worker.profile}) exited unexpectedly with code ${code ?? 'unknown'}`

    worker.child = null
    worker.lastExitCode = code
    worker.lastExitSignal = signal
    clearTimers(worker)

    const exitError = new AroRuntimeWorkerError(reason, 'ARO_WORKER_EXITED', {
      code,
      signal,
      stderr: worker.stderrLines.slice(-10)
    })

    rejectAllPending(worker, exitError)
    failOpenTurns(worker, reason)

    if (worker.rejectReady) {
      const reject = worker.rejectReady
      worker.resolveReady = null
      worker.rejectReady = null
      worker.startPromise = null
      reject(exitError)
    }

    if (worker.stopping) {
      setState(worker, 'stopped', null)

      return
    }

    log(reason)

    const now = Date.now()
    worker.crashTimestamps = worker.crashTimestamps.filter(ts => now - ts < crashWindowMs)
    worker.crashTimestamps.push(now)

    if (worker.crashTimestamps.length <= maxAutoRestarts) {
      worker.restartCount += 1
      const delay = restartBackoffMs * worker.crashTimestamps.length
      setState(worker, 'restarting', reason)
      log(`scheduling auto-restart #${worker.restartCount} for profile=${worker.profile} in ${delay}ms`)

      worker.restartTimer = setTimeout(() => {
        worker.restartTimer = null

        if (!worker.stopping) {
          void startWorker(worker).catch(err => {
            log(
              `auto-restart failed for profile=${worker.profile}: ${err instanceof Error ? err.message : String(err)}`
            )
          })
        }
      }, delay)
    } else {
      setState(
        worker,
        'crashed',
        `${reason}. Auto-restart limit (${maxAutoRestarts}) reached; click Restart worker or inspect diagnostics.`
      )
    }
  }

  function terminateChildTree(child: ChildProcess | null | undefined) {
    if (!child) {
      return
    }

    stopBackendChild(child, { forceKillProcessTree: forceKillTree })
  }

  function startWorker(worker: ManagedWorker): Promise<AroRuntimeDiagnostics> {
    if (shuttingDown) {
      return Promise.reject(new AroRuntimeWorkerError('OLYQA is quitting.', 'ARO_WORKER_STOPPED'))
    }

    if (worker.stopPromise) {
      return Promise.reject(
        new AroRuntimeWorkerError(
          'Cannot start a worker while its stop operation is still in progress.',
          'ARO_WORKER_STOP_IN_PROGRESS'
        )
      )
    }

    if (worker.state === 'ready' && worker.child && !worker.child.killed) {
      return Promise.resolve(snapshot(worker))
    }

    if (worker.startPromise) {
      return worker.startPromise
    }

    if (worker.stopping && worker.child && worker.child.exitCode === null && worker.child.signalCode === null) {
      return Promise.reject(
        new AroRuntimeWorkerError(
          'Cannot start a replacement while the previous worker is still running after an unverified shutdown.',
          'ARO_WORKER_STOP_FAILED'
        )
      )
    }

    worker.stopping = false
    clearTimers(worker)
    setState(worker, 'starting', null)

    const startPromise = new Promise<AroRuntimeDiagnostics>((resolve, reject) => {
      worker.resolveReady = resolve
      worker.rejectReady = reject

      void Promise.resolve()
        .then(() => options.resolveWorkerSpec(worker.profile))
        .then(spec => {
          if (worker.stopping || worker.startPromise !== startPromise) {
            const stoppedErr = new AroRuntimeWorkerError(
              'OLYQA agent worker stopped during startup.',
              'ARO_WORKER_STOPPED'
            )

            if (worker.startPromise === startPromise) {
              worker.resolveReady = null
              worker.rejectReady = null
              worker.startPromise = null
            }

            reject(stoppedErr)

            return
          }

          if (!spec) {
            const msg = `Python runtime unavailable for OLYQA agent worker (profile=${worker.profile}).`
            worker.resolveReady = null
            worker.rejectReady = null
            worker.startPromise = null
            setState(worker, 'unavailable', msg)
            reject(new AroRuntimeWorkerError(msg, 'ARO_RUNTIME_MISSING_PYTHON'))

            return
          }

          const plan = adapter.buildLaunchPlan({
            command: spec.command,
            baseArgs: spec.baseArgs,
            profile: worker.profile,
            env: spec.env,
            gatewayPolicy: spec.gatewayPolicy
          })

          worker.launchPlan = plan
          worker.stdoutBuffer = ''
          worker.startedAt = Date.now()
          worker.lastExitCode = null
          worker.lastExitSignal = null

          let child: ChildProcess

          try {
            const args =
              spec.readProviderKey && process.platform === 'win32' ? [...plan.args, PROVIDER_KEY_PIPE_ARG] : plan.args

            child = spawnChild(plan.command, args, {
              cwd: spec.cwd,
              env: plan.env,
              stdio: ['pipe', 'pipe', 'pipe'],
              ...(process.platform !== 'win32' ? { detached: true } : {}),
              ...hiddenWindowsChildOptions()
            })
          } catch (err) {
            const spawnErr = new AroRuntimeWorkerError(
              `Failed to spawn OLYQA agent worker: ${err instanceof Error ? err.message : String(err)}`,
              'ARO_WORKER_SPAWN_FAILED'
            )

            worker.resolveReady = null
            worker.rejectReady = null
            worker.startPromise = null
            setState(worker, 'crashed', spawnErr.message)
            reject(spawnErr)

            return
          }

          worker.child = child

          // Prevent unhandled async EPIPE errors on stdin from crashing Electron main.
          child.stdin?.on('error', err => {
            log(`worker stdin error (profile=${worker.profile}): ${err.message}`)
          })

          worker.readyTimer = setTimeout(() => {
            worker.readyTimer = null

            const timeoutErr = new AroRuntimeWorkerError(
              `OLYQA agent worker (${worker.profile}) did not emit gateway.ready within ${readyTimeoutMs}ms`,
              'ARO_WORKER_READY_TIMEOUT',
              { stderr: worker.stderrLines.slice(-10) }
            )

            worker.stopping = true
            terminateChildTree(child)
            worker.child = null
            worker.resolveReady = null
            worker.rejectReady = null
            worker.startPromise = null
            setState(worker, 'crashed', timeoutErr.message)
            reject(timeoutErr)
          }, readyTimeoutMs)

          child.stdout?.setEncoding('utf8')
          child.stdout?.on('data', (chunk: string) => {
            if (worker.child !== child) {
              return
            }

            worker.stdoutBuffer += chunk

            if (worker.stdoutBuffer.length > maxStdoutBufferBytes) {
              const overflowErr = new AroRuntimeWorkerError(
                `OLYQA agent worker (${worker.profile}) exceeded stdout buffer limit (${maxStdoutBufferBytes} bytes).`,
                'ARO_STDOUT_BUFFER_OVERFLOW'
              )

              worker.stdoutBuffer = ''
              worker.stopping = true
              clearTimers(worker)
              // Detach before killing: a synchronous 'exit' must not win the race and report a plain exit.
              worker.child = null
              terminateChildTree(child)
              rejectAllPending(worker, overflowErr)

              if (worker.rejectReady) {
                const rejectStart = worker.rejectReady
                worker.resolveReady = null
                worker.rejectReady = null
                worker.startPromise = null
                rejectStart(overflowErr)
              }

              setState(worker, 'crashed', overflowErr.message)

              return
            }

            let newlineIndex = worker.stdoutBuffer.indexOf('\n')

            while (newlineIndex >= 0) {
              const line = worker.stdoutBuffer.slice(0, newlineIndex).trim()
              worker.stdoutBuffer = worker.stdoutBuffer.slice(newlineIndex + 1)

              if (line) {
                try {
                  const parsed = JSON.parse(line) as unknown

                  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    const frame = parsed as Record<string, unknown>

                    if (frame.method === PROVIDER_KEY_PIPE_METHOD || isProviderKeyPipeId(frame.id)) {
                      const stdin = child.stdin

                      // This closure belongs to the exact child that emitted the request, not a successor.
                      if (
                        process.platform === 'win32' &&
                        spec.readProviderKey &&
                        worker.child === child &&
                        worker.state === 'ready' &&
                        !worker.stopping &&
                        stdin?.writable &&
                        stdin.writableLength < 64 * 1024
                      ) {
                        const reply = answerProviderKeyRequest(frame, spec.readProviderKey)

                        if (reply) {
                          try {
                            stdin.write(`${JSON.stringify(reply)}\n`)
                          } catch {
                            // Broken pipe: the bounded worker wait ends without exposing the payload.
                          }
                        }
                      }
                    } else {
                      handleStdoutFrame(worker, frame)
                    }
                  }
                } catch {
                  // Non-JSON diagnostic line on stdout — record for forensics without crashing parser.
                  pushStderr(worker, `[stdout:non-json] ${line}`)
                }
              }

              newlineIndex = worker.stdoutBuffer.indexOf('\n')
            }
          })

          child.stderr?.setEncoding('utf8')
          child.stderr?.on('data', (chunk: string) => {
            pushStderr(worker, chunk)
          })

          child.on('error', err => {
            if (worker.child !== child) {
              return
            }

            const procErr = new AroRuntimeWorkerError(
              `OLYQA agent worker process error: ${err.message}`,
              'ARO_WORKER_PROCESS_ERROR'
            )

            worker.child = null
            clearTimers(worker)
            rejectAllPending(worker, procErr)

            if (worker.rejectReady) {
              const rejectStart = worker.rejectReady
              worker.resolveReady = null
              worker.rejectReady = null
              worker.startPromise = null
              rejectStart(procErr)
            }

            setState(worker, 'crashed', procErr.message)
          })

          child.on('exit', (code, signal) => {
            if (worker.child !== child) {
              return
            }

            handleUnexpectedExit(worker, code, signal)
          })
        })
        .catch(err => {
          if (worker.startPromise === startPromise) {
            worker.resolveReady = null
            worker.rejectReady = null
            worker.startPromise = null
          }

          const wrapped =
            err instanceof AroRuntimeWorkerError
              ? err
              : new AroRuntimeWorkerError(
                  `Failed to resolve OLYQA agent worker spec: ${err instanceof Error ? err.message : String(err)}`,
                  'ARO_WORKER_SPEC_FAILED'
                )

          if (!worker.stopping) {
            setState(worker, 'crashed', wrapped.message)
          }

          reject(wrapped)
        })
    })

    // Set synchronously BEFORE resolveWorkerSpec resolves so concurrent start()
    // calls share this single-flight promise and never double-spawn.
    worker.startPromise = startPromise

    return startPromise
  }

  function stopWorker(worker: ManagedWorker): Promise<void> {
    if (worker.stopPromise) {
      return worker.stopPromise
    }

    // Install the barrier synchronously before any asynchronous shutdown work.
    // A start arriving after this call must not race the exit event or cleanup.
    const stopPromise = Promise.resolve().then(async () => {
      worker.stopping = true
      clearTimers(worker)
      rejectAllPending(worker, new AroRuntimeWorkerError('OLYQA agent worker stopped.', 'ARO_WORKER_STOPPED'))

      if (worker.rejectReady) {
        const reject = worker.rejectReady
        worker.resolveReady = null
        worker.rejectReady = null
        worker.startPromise = null
        reject(new AroRuntimeWorkerError('OLYQA agent worker stopped during startup.', 'ARO_WORKER_STOPPED'))
      } else {
        worker.startPromise = null
      }

      const child = worker.child

      if (!child) {
        setState(worker, 'stopped', null)

        return
      }

      const exited = () => child.exitCode !== null || child.signalCode !== null

      const waitGracefully = () =>
        new Promise<void>(resolve => {
          if (exited()) {
            resolve()

            return
          }

          const finish = () => {
            clearTimeout(timer)
            child.removeListener('exit', finish)
            resolve()
          }

          const timer = setTimeout(finish, shutdownGraceMs)
          child.once('exit', finish)

          try {
            child.stdin?.end()
          } catch {
            // ignore
          }
        })

      await waitGracefully()

      if (!exited()) {
        terminateChildTree(child)

        try {
          await waitForBackendExit(child, { forceKillProcessTree: forceKillTree }, 1_000)
        } catch (err) {
          const detail = err instanceof Error ? err.message : String(err)

          if (!exited()) {
            const message = `Worker shutdown could not be verified for profile "${worker.profile}"; retaining process ownership and blocking replacement starts. ${detail}`
            log(message)
            setState(worker, 'unavailable', message)
            throw new AroRuntimeWorkerError(message, 'ARO_WORKER_STOP_FAILED')
          }

          log(`worker exit wait warning after confirmed exit (profile=${worker.profile}): ${detail}`)
        }
      }

      if (!exited()) {
        const message = `Worker shutdown could not be verified for profile "${worker.profile}"; retaining process ownership and blocking replacement starts.`
        setState(worker, 'unavailable', message)
        throw new AroRuntimeWorkerError(message, 'ARO_WORKER_STOP_FAILED')
      }

      if (worker.child === child) {
        worker.child = null
      }

      setState(worker, 'stopped', null)
    })

    worker.stopPromise = stopPromise
    void stopPromise
      .finally(() => {
        if (worker.stopPromise === stopPromise) {
          worker.stopPromise = null
        }
      })
      .catch(() => undefined)

    return stopPromise
  }

  async function stopAll(): Promise<void> {
    await Promise.all([...workers.values()].map(worker => stopWorker(worker)))
  }

  return {
    start(profile?: string) {
      try {
        return startWorker(getOrCreateWorker(profile))
      } catch (err) {
        return Promise.reject(err)
      }
    },
    stop(profile?: string) {
      try {
        return stopWorker(getOrCreateWorker(profile))
      } catch (err) {
        return Promise.reject(err)
      }
    },
    stopAll,
    shutdown() {
      // The renderer stays alive during a deferred quit and keeps sending requests.
      shuttingDown = true

      return stopAll()
    },
    async restart(profile?: string) {
      const worker = getOrCreateWorker(profile)
      await stopWorker(worker)
      worker.crashTimestamps = []
      worker.restartCount = 0

      return startWorker(worker)
    },
    async request<T = unknown>(
      method: string,
      params: Record<string, unknown> = {},
      opts?: { profile?: string; timeoutMs?: number }
    ): Promise<T> {
      if (method === PROVIDER_KEY_PIPE_METHOD) {
        throw new AroRuntimeWorkerError('This method is private to the owned worker.', 'ARO_INVALID_REQUEST')
      }

      const worker = getOrCreateWorker(opts?.profile)

      if (worker.state !== 'ready' || !worker.child) {
        await startWorker(worker)
      }

      const id = worker.nextId++
      const rawTimeout = opts?.timeoutMs

      const timeoutMs =
        typeof rawTimeout === 'number' && Number.isFinite(rawTimeout) && rawTimeout > 0
          ? Math.min(Math.max(Math.floor(rawTimeout), MIN_REQUEST_TIMEOUT_MS), MAX_TIMER_MS)
          : defaultRequestTimeoutMs

      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          worker.pending.delete(id)
          reject(
            new AroRuntimeWorkerError(`OLYQA runtime RPC '${method}' timed out after ${timeoutMs}ms`, 'ARO_RPC_TIMEOUT')
          )
        }, timeoutMs)

        worker.pending.set(id, {
          method,
          resolve: resolve as (value: unknown) => void,
          reject,
          timer
        })

        const sent = writeFrame(worker, {
          jsonrpc: '2.0',
          id,
          method,
          params
        })

        if (!sent) {
          clearTimeout(timer)
          worker.pending.delete(id)
          reject(new AroRuntimeWorkerError('OLYQA agent worker stdin is not writable.', 'ARO_WORKER_NOT_WRITABLE'))
        }
      })
    },
    respondToServerRequest(id, response, profile?: string) {
      if (isProviderKeyPipeId(id)) {
        return false
      }

      const worker = getOrCreateWorker(profile)

      if (!worker.child) {
        return false
      }

      const frame: Record<string, unknown> = {
        jsonrpc: '2.0',
        id,
        ...(response.error ? { error: response.error } : { result: response.result ?? null })
      }

      return writeFrame(worker, frame)
    },
    getDiagnostics(profile?: string) {
      return snapshot(getOrCreateWorker(profile))
    },
    getActivePids() {
      const pids: number[] = []

      for (const worker of workers.values()) {
        const pid = worker.child?.pid

        if (typeof pid === 'number' && Number.isInteger(pid) && pid > 0) {
          pids.push(pid)
        }
      }

      return pids
    },
    getTransportMode() {
      return preferredLocalTransport
    },
    setTransportMode(mode: 'direct-stdio' | 'hermes-serve') {
      preferredLocalTransport = mode
      log(`preferred local transport set to ${mode}`)

      for (const worker of workers.values()) {
        emitter.emit('status', snapshot(worker))
      }

      return preferredLocalTransport
    },
    onEvent(listener) {
      emitter.on('event', listener)

      return () => emitter.off('event', listener)
    },
    onServerRequest(listener) {
      emitter.on('server-request', listener)

      return () => emitter.off('server-request', listener)
    },
    onStatusChange(listener) {
      emitter.on('status', listener)

      return () => emitter.off('status', listener)
    }
  }
}
