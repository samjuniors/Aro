import { computed } from 'nanostores'

import { $desktopBoot, enterOfflineWorkspaceMode, exitOfflineWorkspaceMode } from '@/store/boot'
import { $activeGatewayRoute, activeGateway } from '@/store/gateway'
import { $connection, $gatewayState } from '@/store/session'

export type AroRuntimeState = 'connected' | 'connecting' | 'error' | 'offline'

export interface AroRuntimeCapabilities {
  protocol: 'hermes-serve-jsonrpc-v1'
  tools: true
  sessions: true
  approvals: true
  streaming: true
  persistence: true
  offlineWorkspace: true
  remoteGatewaysOptional: true
  messagingGatewaysOptional: true
}

export interface AroRuntimeStatus {
  state: AroRuntimeState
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
  readonly id: 'aro-hermes-serve'
  readonly capabilities: AroRuntimeCapabilities
  getStatus(): AroRuntimeStatus
  isAvailable(): boolean
  request<T = unknown>(method: string, params?: Record<string, unknown>, timeoutMs?: number): Promise<T>
  enterOfflineMode(): void
  openRecovery(): void
}

export const ARO_RUNTIME_CAPABILITIES: AroRuntimeCapabilities = Object.freeze({
  protocol: 'hermes-serve-jsonrpc-v1',
  tools: true,
  sessions: true,
  approvals: true,
  streaming: true,
  persistence: true,
  offlineWorkspace: true,
  remoteGatewaysOptional: true,
  messagingGatewaysOptional: true
})

export const $aroRuntimeStatus = computed(
  [$gatewayState, $desktopBoot, $connection, $activeGatewayRoute],
  (gatewayState, boot, connection, profile): AroRuntimeStatus => {
    const offlineMode = Boolean(boot.offlineMode)
    const connectionMode = connection?.mode === 'local' ? 'local' : connection?.mode === 'remote' ? 'remote' : 'none'

    let state: AroRuntimeState

    if (gatewayState === 'open') {
      state = 'connected'
    } else if (offlineMode) {
      state = 'offline'
    } else if (boot.error) {
      state = 'error'
    } else {
      state = 'connecting'
    }

    return {
      state,
      offlineMode,
      error: boot.error,
      connectionMode,
      profile
    }
  }
)

/**
 * Aro-owned renderer runtime adapter wrapping the active `hermes serve`
 * JSON-RPC/WebSocket gateway. Preserves full wire compatibility for tools,
 * sessions, approvals, streaming, and SQLite persistence while exposing a
 * clean offline-capable boundary to Aro UI surfaces.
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

export const hermesServeRuntimeAdapter = createHermesServeRuntimeAdapter()
