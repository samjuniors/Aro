import { atom, computed } from 'nanostores'

import {
  $directRuntimeReady,
  $preferredLocalTransport,
  type AroLocalTransportMode,
  connectionIsLocal,
  setNativeWorkerReady
} from '@/store/aro-transport'
import { $desktopBoot, enterOfflineWorkspaceMode, exitOfflineWorkspaceMode } from '@/store/boot'
import { activeGateway, dispatchPrimaryServerRequest, emitLocalGatewayEvent } from '@/store/gateway'
import { $activeGatewayProfile } from '@/store/profile'
import { $connection, $gatewayState, setGatewayState } from '@/store/session'

export type AroRuntimeState = 'connected' | 'connecting' | 'error' | 'offline'
export type AroRuntimeTransportId = 'aro-direct-stdio' | 'aro-hermes-serve'

export interface AroRuntimeCapabilities {
  protocol: 'aro-direct-stdio-jsonrpc-v1' | 'hermes-serve-jsonrpc-v1'
  tools: true
  mcp: true
  browser: true
  computerUse: true
  sessions: true
  approvals: true
  streaming: true
  persistence: true
  subagents: true
  backgroundJobs: true
  offlineWorkspace: true
  requiresHermesGateway: boolean
  remoteGatewaysOptional: true
  messagingGatewaysOptional: true
}

export interface AroRuntimeStatus {
  state: AroRuntimeState
  transport: AroRuntimeTransportId
  offlineMode: boolean
  error: string | null
  connectionMode: 'local' | 'remote' | 'none'
  profile: string
}

export class AroRuntimeUnavailableError extends Error {
  readonly code = 'ARO_RUNTIME_UNAVAILABLE'

  constructor(message = 'Agent runtime is unavailable (offline workspace mode).') {
    super(message)
    this.name = 'AroRuntimeUnavailableError'
  }
}

export interface AroRuntimeAdapter {
  readonly id: AroRuntimeTransportId
  readonly capabilities: AroRuntimeCapabilities
  getStatus(): AroRuntimeStatus
  isAvailable(): boolean
  request<T = unknown>(method: string, params?: Record<string, unknown>, timeoutMs?: number): Promise<T>
  restart?(): Promise<void>
  enterOfflineMode(): void
  openRecovery(): void
}

export const ARO_RUNTIME_CAPABILITIES: AroRuntimeCapabilities = Object.freeze({
  protocol: 'hermes-serve-jsonrpc-v1',
  tools: true,
  mcp: true,
  browser: true,
  computerUse: true,
  sessions: true,
  approvals: true,
  streaming: true,
  persistence: true,
  subagents: true,
  backgroundJobs: true,
  offlineWorkspace: true,
  requiresHermesGateway: false,
  remoteGatewaysOptional: true,
  messagingGatewaysOptional: true
})

export const ARO_DIRECT_STDIO_CAPABILITIES: AroRuntimeCapabilities = Object.freeze({
  ...ARO_RUNTIME_CAPABILITIES,
  protocol: 'aro-direct-stdio-jsonrpc-v1',
  requiresHermesGateway: false
})

function activeProfileIsRemote(profile?: string | null): boolean {
  return Boolean(
    typeof window !== 'undefined' && window.hermesDesktop?.aroRuntime?.isProfileRemote?.(profile || 'default')
  )
}

/** This window is served by the direct-stdio worker: preferred locally and not pointed at a remote backend. */
export const $directStdioActive = computed(
  [$preferredLocalTransport, $connection, $activeGatewayProfile],
  (transport, connection, profile) =>
    transport === 'direct-stdio' && connectionIsLocal(connection) && !activeProfileIsRemote(profile)
)

export { $directRuntimeReady }
export const $directRuntimeError = atom<string | null>(null)

export const $aroRuntimeStatus = computed(
  [
    $gatewayState,
    $desktopBoot,
    $connection,
    $activeGatewayProfile,
    $preferredLocalTransport,
    $directRuntimeReady,
    $directRuntimeError
  ],
  (gatewayState, boot, connection, profile, preferredTransport, directReady, directError): AroRuntimeStatus => {
    const offlineMode = Boolean(boot.offlineMode)
    const connectionMode = connection?.mode === 'local' ? 'local' : connection?.mode === 'remote' ? 'remote' : 'none'

    const usingDirect =
      preferredTransport === 'direct-stdio' && connectionIsLocal(connection) && !activeProfileIsRemote(profile)

    const transport: AroRuntimeTransportId = usingDirect ? 'aro-direct-stdio' : 'aro-hermes-serve'

    let state: AroRuntimeState

    if (usingDirect ? directReady : gatewayState === 'open') {
      state = 'connected'
    } else if (offlineMode) {
      state = 'offline'
    } else if (usingDirect ? directError || boot.error : boot.error) {
      state = 'error'
    } else {
      state = 'connecting'
    }

    return {
      state,
      transport,
      offlineMode,
      error: usingDirect ? directError || boot.error : boot.error,
      connectionMode,
      profile
    }
  }
)

/**
 * OLYQA-owned direct stdio runtime adapter (Electron main -> AroRuntimeSupervisor -> stdio worker).
 * Requires no HTTP server, no WebSocket port, and no Hermes Gateway.
 */
export function createDirectStdioRuntimeAdapter(): AroRuntimeAdapter {
  return {
    id: 'aro-direct-stdio',
    capabilities: ARO_DIRECT_STDIO_CAPABILITIES,
    getStatus() {
      return $aroRuntimeStatus.get()
    },
    isAvailable() {
      return Boolean(typeof window !== 'undefined' && window.hermesDesktop?.aroRuntime)
    },
    async request<T = unknown>(method: string, params: Record<string, unknown> = {}, timeoutMs?: number): Promise<T> {
      const runtime = typeof window !== 'undefined' ? window.hermesDesktop?.aroRuntime : undefined

      if (!runtime) {
        throw new AroRuntimeUnavailableError('OLYQA direct stdio runtime IPC is unavailable in this environment.')
      }

      const profile = $activeGatewayProfile.get() || 'default'

      return runtime.request<T>({ method, params, profile, timeoutMs })
    },
    async restart() {
      const runtime = typeof window !== 'undefined' ? window.hermesDesktop?.aroRuntime : undefined

      if (!runtime) {
        throw new AroRuntimeUnavailableError()
      }

      const profile = $activeGatewayProfile.get() || 'default'
      const diag = await runtime.restart(profile)
      setNativeWorkerReady(profile, diag.state === 'ready')
      $directRuntimeReady.set(diag.state === 'ready')
      $directRuntimeError.set(diag.lastError)
    },
    enterOfflineMode() {
      enterOfflineWorkspaceMode()
    },
    openRecovery() {
      exitOfflineWorkspaceMode()
    }
  }
}

/**
 * OLYQA-owned renderer runtime adapter wrapping the active `hermes serve`
 * JSON-RPC/WebSocket compatibility gateway (also used for optional remote gateways).
 */
export function createHermesServeRuntimeAdapter(): AroRuntimeAdapter {
  return {
    id: 'aro-hermes-serve',
    capabilities: ARO_RUNTIME_CAPABILITIES,
    getStatus() {
      return $aroRuntimeStatus.get()
    },
    isAvailable() {
      return activeGateway()?.connectionState === 'open'
    },
    async request<T = unknown>(method: string, params: Record<string, unknown> = {}, timeoutMs?: number): Promise<T> {
      const gateway = activeGateway()

      if (!gateway || gateway.connectionState !== 'open') {
        throw new AroRuntimeUnavailableError()
      }

      return timeoutMs === undefined
        ? gateway.request<T>(method, params)
        : gateway.request<T>(method, params, timeoutMs)
    },
    enterOfflineMode() {
      enterOfflineWorkspaceMode()
    },
    openRecovery() {
      exitOfflineWorkspaceMode()
    }
  }
}

export const directStdioRuntimeAdapter = createDirectStdioRuntimeAdapter()
export const hermesServeRuntimeAdapter = createHermesServeRuntimeAdapter()

/** Resolve the active runtime adapter for the current connection & local transport mode. */
export function getActiveAroRuntimeAdapter(): AroRuntimeAdapter {
  if ($directStdioActive.get() && directStdioRuntimeAdapter.isAvailable()) {
    return directStdioRuntimeAdapter
  }

  return hermesServeRuntimeAdapter
}

export async function setPreferredLocalTransport(mode: AroLocalTransportMode): Promise<AroLocalTransportMode> {
  const runtime = typeof window !== 'undefined' ? window.hermesDesktop?.aroRuntime : undefined
  const applied = runtime ? await runtime.setTransportMode(mode) : mode
  $preferredLocalTransport.set(applied)

  if ($directStdioActive.get()) {
    if ($directRuntimeReady.get()) {
      setGatewayState('open')
    }
  } else {
    setGatewayState(activeGateway()?.connectionState ?? 'closed')
  }

  return applied
}

export async function getRuntimeDiagnostics(profile?: string) {
  const runtime = typeof window !== 'undefined' ? window.hermesDesktop?.aroRuntime : undefined

  if (!runtime) {
    return null
  }

  return runtime.diagnostics(profile ?? ($activeGatewayProfile.get() || 'default'))
}

/**
 * Hydrate renderer runtime atoms from Electron main's AroRuntimeSupervisor
 * and stay subscribed to worker status/transport transitions (start, crash,
 * auto-restart, unavailable, transport toggle).
 */
export function syncAroRuntimeWithDesktopBridge(): () => void {
  const runtime = typeof window !== 'undefined' ? window.hermesDesktop?.aroRuntime : undefined

  if (!runtime) {
    return () => {}
  }

  const applyDiagnostics = (diag: {
    state: string
    lastError: string | null
    preferredLocalTransport?: AroLocalTransportMode
    profile?: string
  }) => {
    const activeProfile = $activeGatewayProfile.get() || 'default'

    if (diag.preferredLocalTransport) {
      $preferredLocalTransport.set(diag.preferredLocalTransport)
    }

    // Every profile's worker, not only the active one: store/gateway reads this
    // when a native profile becomes the active scope.
    setNativeWorkerReady(diag.profile || activeProfile, diag.state === 'ready')

    if (!diag.profile || diag.profile === activeProfile) {
      const isReady = diag.state === 'ready'
      $directRuntimeReady.set(isReady)
      $directRuntimeError.set(diag.lastError)

      if ($directStdioActive.get()) {
        if (isReady) {
          setGatewayState('open')
        } else if (diag.state === 'crashed' || diag.state === 'stopped') {
          setGatewayState('closed')
        }
      }
    }
  }

  void runtime
    .getTransportMode()
    .then(mode => {
      $preferredLocalTransport.set(mode)
    })
    .catch(() => undefined)

  void runtime
    .diagnostics($activeGatewayProfile.get() || 'default')
    .then(applyDiagnostics)
    .catch(() => undefined)

  const unsubStatus = runtime.onStatusChange(applyDiagnostics)

  const unsubEvent = runtime.onEvent?.(eventFrame => {
    if ($preferredLocalTransport.get() === 'direct-stdio') {
      const sessionId =
        eventFrame.sessionId ||
        (eventFrame.payload && typeof eventFrame.payload === 'object' && 'session_id' in eventFrame.payload
          ? String((eventFrame.payload as { session_id?: unknown }).session_id || '')
          : undefined)

      emitLocalGatewayEvent({
        type: eventFrame.type,
        payload: eventFrame.payload,
        profile: eventFrame.profile,
        session_id: sessionId,
        seq: eventFrame.seq
      } as any)
    }
  })

  const unsubServerRequest = runtime.onServerRequest?.(serverReq => {
    if ($preferredLocalTransport.get() === 'direct-stdio') {
      dispatchPrimaryServerRequest(
        {
          id: String(serverReq.id),
          method: serverReq.method,
          params: (serverReq.params || {}) as any,
          respond: result => {
            void runtime.respond({
              id: serverReq.id,
              result,
              profile: serverReq.profile
            })
          },
          fail: (code: number, message: string) => {
            void runtime.respond({
              id: serverReq.id,
              error: { code, message },
              profile: serverReq.profile
            })
          }
        },
        serverReq.profile
      )
    }
  })

  return () => {
    unsubStatus?.()
    unsubEvent?.()
    unsubServerRequest?.()
  }
}

if (typeof window !== 'undefined' && window.hermesDesktop?.aroRuntime) {
  queueMicrotask(() => {
    syncAroRuntimeWithDesktopBridge()
  })
}
