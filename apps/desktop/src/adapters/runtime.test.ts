// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $preferredLocalTransport } from '@/store/aro-transport'
import { $desktopBoot, completeDesktopBoot, enterOfflineWorkspaceMode, failDesktopBoot } from '@/store/boot'
import { $activeGatewayProfile } from '@/store/profile'
import { setConnection, setGatewayState } from '@/store/session'

import {
  $aroRuntimeStatus,
  $directRuntimeError,
  $directRuntimeReady,
  $directStdioActive,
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
  $activeGatewayProfile.set('default')
  $directRuntimeReady.set(false)
  $directRuntimeError.set(null)
  delete (window as unknown as { hermesDesktop?: unknown }).hermesDesktop
})

describe('OLYQA renderer runtime adapter', () => {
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

  it('routes a per-profile remote override via hermes-serve without affecting local profiles', async () => {
    Object.defineProperty(window, 'hermesDesktop', {
      configurable: true,
      value: {
        aroRuntime: {
          isProfileRemote: (profile?: string) => profile === 'work',
          setTransportMode: vi.fn(async (mode: 'direct-stdio' | 'hermes-serve') => mode)
        }
      }
    })

    await setPreferredLocalTransport('direct-stdio')
    setConnection({ mode: 'local' } as never)
    $activeGatewayProfile.set('default')
    expect($directStdioActive.get()).toBe(true)
    expect(getActiveAroRuntimeAdapter().id).toBe('aro-direct-stdio')

    $activeGatewayProfile.set('work')
    expect($directStdioActive.get()).toBe(false)
    expect($aroRuntimeStatus.get().transport).toBe('aro-hermes-serve')
    expect(getActiveAroRuntimeAdapter().id).toBe('aro-hermes-serve')
  })

  it('subscribes to stdio events and server requests in syncAroRuntimeWithDesktopBridge', async () => {
    let capturedEventListener: ((e: any) => void) | undefined
    let capturedServerReqListener: ((r: any) => void) | undefined
    let capturedStatusListener: ((s: any) => void) | undefined

    const onEventMock = vi.fn((listener) => {
      capturedEventListener = listener

      return vi.fn()
    })

    const onServerRequestMock = vi.fn((listener) => {
      capturedServerReqListener = listener

      return vi.fn()
    })

    const onStatusChangeMock = vi.fn((listener) => {
      capturedStatusListener = listener

      return vi.fn()
    })

    const respondMock = vi.fn().mockResolvedValue(true)

    Object.defineProperty(window, 'hermesDesktop', {
      configurable: true,
      value: {
        aroRuntime: {
          getTransportMode: vi.fn().mockResolvedValue('direct-stdio'),
          diagnostics: vi.fn().mockResolvedValue({ state: 'ready', lastError: null }),
          onEvent: onEventMock,
          onServerRequest: onServerRequestMock,
          onStatusChange: onStatusChangeMock,
          respond: respondMock
        }
      }
    })

    const { syncAroRuntimeWithDesktopBridge } = await import('./runtime')
    const cleanup = syncAroRuntimeWithDesktopBridge()

    expect(onEventMock).toHaveBeenCalled()
    expect(onServerRequestMock).toHaveBeenCalled()
    expect(onStatusChangeMock).toHaveBeenCalled()

    // Test event dispatch
    $preferredLocalTransport.set('direct-stdio')
    expect(capturedEventListener).toBeDefined()
    capturedEventListener!({
      type: 'message.chunk',
      payload: { text: 'chunk 1', session_id: 's-1' },
      profile: 'default'
    })

    // Test server request dispatch
    expect(capturedServerReqListener).toBeDefined()
    capturedServerReqListener!({
      id: 42,
      method: 'tool.approval',
      params: { command: 'git status' },
      profile: 'default'
    })

    cleanup()
  })
})
