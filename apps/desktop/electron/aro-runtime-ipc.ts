/**
 * Electron IPC registration for the OLYQA Runtime Supervisor (`aro:runtime:*`).
 *
 * Bridges renderer requests, streaming agent events, interactive approval/clarify
 * requests, crash diagnostics, and transport switching through Electron's
 * contextBridge without requiring an HTTP or WebSocket server.
 */

import { type IpcMain, type WebContents } from 'electron'

import { type AroRuntimeSupervisor, AroRuntimeWorkerError } from './aro-runtime-supervisor'

export const ARO_RUNTIME_CHANNELS = {
  start: 'aro:runtime:start',
  stop: 'aro:runtime:stop',
  restart: 'aro:runtime:restart',
  diagnostics: 'aro:runtime:diagnostics',
  request: 'aro:runtime:request',
  respond: 'aro:runtime:respond',
  getTransportMode: 'aro:runtime:getTransportMode',
  setTransportMode: 'aro:runtime:setTransportMode',
  event: 'aro:runtime:event',
  serverRequest: 'aro:runtime:server-request',
  statusChanged: 'aro:runtime:status-changed'
} as const

const HANDLED_CHANNELS = [
  ARO_RUNTIME_CHANNELS.start,
  ARO_RUNTIME_CHANNELS.stop,
  ARO_RUNTIME_CHANNELS.restart,
  ARO_RUNTIME_CHANNELS.diagnostics,
  ARO_RUNTIME_CHANNELS.request,
  ARO_RUNTIME_CHANNELS.respond,
  ARO_RUNTIME_CHANNELS.getTransportMode,
  ARO_RUNTIME_CHANNELS.setTransportMode
] as const

export interface RegisterAroRuntimeIpcOptions {
  ipcMain: Pick<IpcMain, 'handle'> & Partial<Pick<IpcMain, 'removeHandler'>>
  supervisor: AroRuntimeSupervisor
  getBroadcastTargets: () => WebContents[]
  /** Is this profile served by a remote backend? No local worker may start for it then. */
  remoteActive?: (profile: string) => boolean
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

export function registerAroRuntimeIpc({
  ipcMain,
  supervisor,
  getBroadcastTargets,
  remoteActive = (_profile: string) => false
}: RegisterAroRuntimeIpcOptions): () => void {
  // Refused here, before the supervisor, so a renderer request that races the
  // connection config at boot neither spawns a local agent nor flips worker status.
  // A missing profile means 'default', as the supervisor reads it.
  const refuseWhileRemote = (profile?: string) => {
    if (remoteActive(profile || 'default')) {
      throw new AroRuntimeWorkerError(
        'A remote backend is active; the local OLYQA worker is not started.',
        'ARO_REMOTE_ACTIVE'
      )
    }
  }

  const broadcast = (channel: string, payload: unknown) => {
    for (const wc of getBroadcastTargets()) {
      if (!wc.isDestroyed()) {
        wc.send(channel, payload)
      }
    }
  }

  const unsubEvent = supervisor.onEvent(event => broadcast(ARO_RUNTIME_CHANNELS.event, event))
  const unsubServerRequest = supervisor.onServerRequest(req => broadcast(ARO_RUNTIME_CHANNELS.serverRequest, req))
  const unsubStatus = supervisor.onStatusChange(diag => broadcast(ARO_RUNTIME_CHANNELS.statusChanged, diag))

  ipcMain.handle(ARO_RUNTIME_CHANNELS.start, (_event, profile?: string) => {
    refuseWhileRemote(profile)

    return supervisor.start(profile)
  })
  ipcMain.handle(ARO_RUNTIME_CHANNELS.stop, (_event, profile?: string) => supervisor.stop(profile))
  ipcMain.handle(ARO_RUNTIME_CHANNELS.restart, (_event, profile?: string) => {
    refuseWhileRemote(profile)

    return supervisor.restart(profile)
  })
  ipcMain.handle(ARO_RUNTIME_CHANNELS.diagnostics, (_event, profile?: string) => supervisor.getDiagnostics(profile))
  ipcMain.handle(ARO_RUNTIME_CHANNELS.request, (_event, payload: unknown) => {
    if (!isPlainRecord(payload) || typeof payload.method !== 'string' || !payload.method.trim()) {
      throw new AroRuntimeWorkerError(
        'Invalid aro:runtime:request payload: method must be a non-empty string.',
        'ARO_INVALID_REQUEST'
      )
    }

    const method = payload.method.trim()

    // Profile lifecycle checks live in the main-process REST bridge.
    if (method === 'desktop.rest') {
      throw new AroRuntimeWorkerError('Use the Desktop API bridge for REST requests.', 'ARO_INVALID_REQUEST')
    }

    const params = payload.params === undefined ? {} : isPlainRecord(payload.params) ? payload.params : null

    if (!params) {
      throw new AroRuntimeWorkerError(
        'Invalid aro:runtime:request payload: params must be a plain object.',
        'ARO_INVALID_REQUEST'
      )
    }

    const profile =
      payload.profile === undefined
        ? undefined
        : typeof payload.profile === 'string'
          ? payload.profile
          : String(payload.profile)
    const timeoutMs =
      typeof payload.timeoutMs === 'number' && Number.isFinite(payload.timeoutMs) ? payload.timeoutMs : undefined

    refuseWhileRemote(profile)

    return supervisor.request(method, params, { profile, timeoutMs })
  })
  ipcMain.handle(ARO_RUNTIME_CHANNELS.respond, (_event, payload: unknown) => {
    if (!isPlainRecord(payload) || (typeof payload.id !== 'number' && typeof payload.id !== 'string')) {
      throw new AroRuntimeWorkerError(
        'Invalid aro:runtime:respond payload: id must be a string or number.',
        'ARO_INVALID_RESPONSE'
      )
    }

    const profile =
      payload.profile === undefined
        ? undefined
        : typeof payload.profile === 'string'
          ? payload.profile
          : String(payload.profile)

    const error = isPlainRecord(payload.error)
      ? {
          code: typeof payload.error.code === 'number' ? payload.error.code : -32000,
          message: typeof payload.error.message === 'string' ? payload.error.message : 'Error',
          data: payload.error.data
        }
      : undefined

    return supervisor.respondToServerRequest(payload.id, { result: payload.result, error }, profile)
  })
  ipcMain.handle(ARO_RUNTIME_CHANNELS.getTransportMode, () => supervisor.getTransportMode())
  ipcMain.handle(ARO_RUNTIME_CHANNELS.setTransportMode, (_event, mode: 'direct-stdio' | 'hermes-serve') =>
    supervisor.setTransportMode(mode === 'direct-stdio' ? 'direct-stdio' : 'hermes-serve')
  )

  return () => {
    unsubEvent()
    unsubServerRequest()
    unsubStatus()

    for (const channel of HANDLED_CHANNELS) {
      ipcMain.removeHandler?.(channel)
    }
  }
}
