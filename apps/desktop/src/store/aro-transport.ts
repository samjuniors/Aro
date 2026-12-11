import { atom } from 'nanostores'

import { $connection } from '@/store/session'

// Kept free of load-time side effects: store/gateway.ts consults this on every
// request, so it must not drag adapters/runtime (and its computed atoms) in.

export type AroLocalTransportMode = 'direct-stdio' | 'hermes-serve'

// Matches main's default until runtime.getTransportMode() answers.
export const $preferredLocalTransport = atom<AroLocalTransportMode>('direct-stdio')

/** True when a local request should go over the Aro direct-stdio worker instead of the Hermes WebSocket. */
export function isAroDirectStdioActive(connectionId?: string | null, profile?: string | null): boolean {
  if (typeof window === 'undefined' || !window.hermesDesktop?.aroRuntime) {
    return false
  }

  if ($preferredLocalTransport.get() !== 'direct-stdio') {
    return false
  }

  const id = String(connectionId ?? '').trim()

  if (id && id !== 'local') {
    return false
  }

  const targetProfile = String(profile ?? '').trim()

  if (targetProfile && window.hermesDesktop.aroRuntime.isProfileRemote?.(targetProfile)) {
    return false
  }

  return connectionIsLocal($connection.get())
}

let lastKnownLocal: boolean | null = null

/**
 * Is this connection served locally? A null descriptor (boot, a failed
 * re-mint) is not evidence of local mode: fall back to the last known mode,
 * else to main's answer at preload, so a remote window never routes locally.
 */
export function connectionIsLocal(connection: { mode?: string } | null): boolean {
  if (connection) {
    lastKnownLocal = connection.mode !== 'remote'

    return lastKnownLocal
  }

  return lastKnownLocal ?? !(typeof window !== 'undefined' && window.hermesDesktop?.aroRuntime?.remoteActiveAtBoot)
}
