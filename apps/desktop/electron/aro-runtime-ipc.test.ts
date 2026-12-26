import assert from 'node:assert/strict'

import { describe, it, vi } from 'vitest'

import { ARO_RUNTIME_CHANNELS, registerAroRuntimeIpc } from './aro-runtime-ipc'
import type { AroRuntimeDiagnostics, AroRuntimeEventFrame, AroRuntimeSupervisor } from './aro-runtime-supervisor'

describe('registerAroRuntimeIpc', () => {
  it('routes invoke calls to the supervisor and broadcasts worker events to live webContents', async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>()
    let emitEvent: ((ev: AroRuntimeEventFrame) => void) | null = null
    let emitStatus: ((diag: AroRuntimeDiagnostics) => void) | null = null

    const supervisor: AroRuntimeSupervisor = {
      start: vi.fn(async () => ({ state: 'ready' }) as AroRuntimeDiagnostics),
      stop: vi.fn(async () => undefined),
      stopAll: vi.fn(async () => undefined),
      shutdown: vi.fn(async () => undefined),
      restart: vi.fn(async () => ({ state: 'ready' }) as AroRuntimeDiagnostics),
      request: vi.fn(async (method: string) => ({ echoed: method }) as never),
      respondToServerRequest: vi.fn(() => true),
      getDiagnostics: vi.fn(
        () => ({ state: 'ready', preferredLocalTransport: 'direct-stdio' }) as AroRuntimeDiagnostics
      ),
      getActivePids: vi.fn(() => []),
      getTransportMode: vi.fn(() => 'direct-stdio' as const),
      setTransportMode: vi.fn(mode => mode),
      onEvent: fn => {
        emitEvent = fn

        return () => undefined
      },
      onServerRequest: () => () => undefined,
      onStatusChange: fn => {
        emitStatus = fn

        return () => undefined
      }
    }

    const sent: Array<{ channel: string; payload: unknown }> = []

    const liveTarget = {
      isDestroyed: () => false,
      send: (channel: string, payload: unknown) => sent.push({ channel, payload })
    }

    const deadTarget = {
      isDestroyed: () => true,
      send: () => {
        throw new Error('should not send to destroyed webContents')
      }
    }

    const removed: string[] = []

    const dispose = registerAroRuntimeIpc({
      ipcMain: {
        handle: ((channel: string, listener: (...args: unknown[]) => unknown) => {
          handlers.set(channel, listener)
        }) as unknown as Electron.IpcMain['handle'],
        removeHandler: (channel: string) => {
          removed.push(channel)
          handlers.delete(channel)
        }
      },
      supervisor,
      getBroadcastTargets: () => [liveTarget, deadTarget] as never[]
    })

    const res = await handlers.get(ARO_RUNTIME_CHANNELS.request)?.({}, { method: 'config.get', params: {} })
    assert.deepEqual(res, { echoed: 'config.get' })
    assert.throws(
      () => handlers.get(ARO_RUNTIME_CHANNELS.request)?.({}, { method: ' desktop.rest ', params: {} }),
      /Desktop API bridge/
    )
    assert.equal(vi.mocked(supervisor.request).mock.calls.length, 1)

    assert.throws(() => handlers.get(ARO_RUNTIME_CHANNELS.request)?.({}, { method: '' }))
    assert.throws(() => handlers.get(ARO_RUNTIME_CHANNELS.respond)?.({}, null))

    const mode = await handlers.get(ARO_RUNTIME_CHANNELS.setTransportMode)?.({}, 'direct-stdio')
    assert.equal(mode, 'direct-stdio')

    emitEvent?.({ type: 'stream.delta', payload: { delta: 'hi' }, profile: 'default' })
    emitStatus?.({ state: 'ready' } as AroRuntimeDiagnostics)

    assert.equal(sent.length, 2)
    assert.equal(sent[0].channel, ARO_RUNTIME_CHANNELS.event)
    assert.equal(sent[1].channel, ARO_RUNTIME_CHANNELS.statusChanged)

    dispose()
    assert.equal(removed.length, 8)
    assert.equal(handlers.size, 0)
  })

  it('starts no local worker while a remote backend is active', () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>()

    const supervisor = {
      start: vi.fn(),
      restart: vi.fn(),
      request: vi.fn(),
      onEvent: () => () => undefined,
      onServerRequest: () => () => undefined,
      onStatusChange: () => () => undefined
    } as unknown as AroRuntimeSupervisor

    registerAroRuntimeIpc({
      ipcMain: {
        handle: ((channel: string, listener: (...args: unknown[]) => unknown) => {
          handlers.set(channel, listener)
        }) as unknown as Electron.IpcMain['handle']
      },
      supervisor,
      getBroadcastTargets: () => [],
      remoteActive: () => true
    })

    assert.throws(
      () => handlers.get(ARO_RUNTIME_CHANNELS.request)?.({}, { method: 'config.get', params: {} }),
      /remote backend/
    )
    assert.throws(() => handlers.get(ARO_RUNTIME_CHANNELS.start)?.({}, 'default'), /remote backend/)
    assert.throws(() => handlers.get(ARO_RUNTIME_CHANNELS.restart)?.({}, 'default'), /remote backend/)
    assert.equal(vi.mocked(supervisor.restart).mock.calls.length, 0)
    assert.equal(vi.mocked(supervisor.request).mock.calls.length, 0)
    assert.equal(vi.mocked(supervisor.start).mock.calls.length, 0)
  })

  it('refuses only the profiles a remote backend serves', () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>()

    const supervisor = {
      start: vi.fn(),
      request: vi.fn(),
      onEvent: () => () => undefined,
      onServerRequest: () => () => undefined,
      onStatusChange: () => () => undefined
    } as unknown as AroRuntimeSupervisor

    registerAroRuntimeIpc({
      ipcMain: {
        handle: ((channel: string, listener: (...args: unknown[]) => unknown) => {
          handlers.set(channel, listener)
        }) as unknown as Electron.IpcMain['handle']
      },
      supervisor,
      getBroadcastTargets: () => [],
      remoteActive: profile => profile === 'work'
    })

    assert.throws(
      () => handlers.get(ARO_RUNTIME_CHANNELS.request)?.({}, { method: 'config.get', profile: 'work' }),
      /remote backend/
    )
    handlers.get(ARO_RUNTIME_CHANNELS.request)?.({}, { method: 'config.get', profile: 'p2' })
    handlers.get(ARO_RUNTIME_CHANNELS.start)?.({}, 'p2')
    assert.equal(vi.mocked(supervisor.request).mock.calls.length, 1)
    assert.equal(vi.mocked(supervisor.start).mock.calls.length, 1)
  })
})
