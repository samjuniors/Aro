import { afterEach, describe, expect, it, vi } from 'vitest'

import { $desktopBoot, completeDesktopBoot, enterOfflineWorkspaceMode, failDesktopBoot } from '@/store/boot'
import { setConnection, setGatewayState } from '@/store/session'

import {
  $aroRuntimeStatus,
  $directRuntimeError,
  $directRuntimeReady,
  $preferredLocalTransport,
  AroRuntimeUnavailableError,
  createDirectStdioRuntimeAdapter,
  createHermesServeRuntimeAdapter,
  getActiveAroRuntimeAdapter,
  setPreferredLocalTransport
} from './runtime'

afterEach(() => {
  completeDesktopBoot()
  setGatewayState('closed')
  setConnection(null)
  $preferredLocalTransport.set('hermes-serve')
  $directRuntimeReady.set(false)
  $directRuntimeError.set(null)
  delete (window as unknown as { hermesDesktop?: unknown }).hermesDesktop
})

describe('Aro renderer runtime adapter', () => {
  it('exposes hermes-serve compatibility capabilities and offline workspace mode', () => {
    const adapter = createHermesServeRuntimeAdapter()

    expect(adapter.id).toBe('aro-hermes-serve')
    expect(adapter.capabilities.protocol).toBe('hermes-serve-jsonrpc-v1')
    expect(adapter.capabilities.tools).toBe(true)
    expect(adapter.capabilities.sessions).toBe(true)
    expect(adapter.capabilities.approvals).toBe(true)
    expect(adapter.capabilities.streaming).toBe(true)
    expect(adapter.capabilities.persistence).toBe(true)
    expect(adapter.capabilities.offlineWorkspace).toBe(true)
    expect(adapter.capabilities.remoteGatewaysOptional).toBe(true)
    expect(adapter.capabilities.messagingGatewaysOptional).toBe(true)
  })

  it('transitions cleanly between error, offline, and connected states', async () => {
    const adapter = createHermesServeRuntimeAdapter()

    setGatewayState('closed')
    failDesktopBoot('Backend failed to start')
    expect($aroRuntimeStatus.get().state).toBe('error')
    expect(adapter.isAvailable()).toBe(false)

    await expect(adapter.request('ping')).rejects.toBeInstanceOf(AroRuntimeUnavailableError)

    enterOfflineWorkspaceMode()
    expect($aroRuntimeStatus.get().state).toBe('offline')
    expect($aroRuntimeStatus.get().offlineMode).toBe(true)

    adapter.openRecovery()
    expect($desktopBoot.get().offlineMode).toBe(false)
    expect($aroRuntimeStatus.get().state).toBe('error')

    setGatewayState('open')
    completeDesktopBoot()
    expect($aroRuntimeStatus.get().state).toBe('connected')
  })

  it('routes local calls through direct stdio when enabled and switches to hermes-serve for remote connections', async () => {
    const requestMock = vi.fn().mockResolvedValue({ ok: true })
    const setTransportModeMock = vi.fn(async (mode: 'direct-stdio' | 'hermes-serve') => mode)

    Object.defineProperty(window, 'hermesDesktop', {
      configurable: true,
      value: {
        aroRuntime: {
          request: requestMock,
          setTransportMode: setTransportModeMock,
          restart: vi.fn().mockResolvedValue({ state: 'ready', lastError: null })
        }
      }
    })

    const direct = createDirectStdioRuntimeAdapter()
    expect(direct.id).toBe('aro-direct-stdio')
    expect(direct.capabilities.requiresHermesGateway).toBe(false)
    expect(direct.isAvailable()).toBe(true)

    await setPreferredLocalTransport('direct-stdio')
    expect(setTransportModeMock).toHaveBeenCalledWith('direct-stdio')
    expect(getActiveAroRuntimeAdapter().id).toBe('aro-direct-stdio')

    const res = await getActiveAroRuntimeAdapter().request('sessions.list', { limit: 5 })
    expect(res).toEqual({ ok: true })
    expect(requestMock).toHaveBeenCalledWith({
      method: 'sessions.list',
      params: { limit: 5 },
      profile: 'default',
      timeoutMs: undefined
    })

    // Switching to an optional remote gateway routes via the remote-compatible adapter.
    setConnection({ mode: 'remote' } as never)
    expect(getActiveAroRuntimeAdapter().id).toBe('aro-hermes-serve')
  })
})
