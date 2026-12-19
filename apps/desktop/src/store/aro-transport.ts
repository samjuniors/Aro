import { atom } from 'nanostores'

import { $connection } from '@/store/session'

// Kept free of load-time side effects: store/gateway.ts consults this on every
// request, so it must not drag adapters/runtime (and its computed atoms) in.

export type AroLocalTransportMode = 'direct-stdio' | 'hermes-serve'

// Matches main's default until runtime.getTransportMode() answers.
export const $preferredLocalTransport = atom<AroLocalTransportMode>('direct-stdio')

// The active profile's stdio worker is ready (re-exported by adapters/runtime).
export const $directRuntimeReady = atom<boolean>(false)

/** True when a local request should go over the OLYQA direct-stdio worker instead of the Hermes WebSocket. */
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

/**
 * A plain local-pool profile (no registry connection) served by its own stdio
 * worker. Decided by that profile's own route, not the window's foreground
 * descriptor: a primary with a remote override does not make a local
 * secondary remote, and main answers a global remote for every profile.
 */
export function isLocalProfileNative(connectionId?: string | null, profile?: string | null): boolean {
  const id = String(connectionId ?? '').trim()
  const runtime = typeof window === 'undefined' ? undefined : window.hermesDesktop?.aroRuntime
  const target = String(profile ?? '').trim()

  if ((id && id !== 'local') || !runtime || $preferredLocalTransport.get() !== 'direct-stdio') {
    return false
  }

  if (!target || typeof runtime.isProfileRemote !== 'function') {
    return isAroDirectStdioActive(connectionId, profile)
  }

  return !runtime.isProfileRemote(target)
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

// Readiness of each local native (direct-stdio) profile worker, keyed by bare
// profile name. Lives here, not in adapters/runtime, so store/gateway.ts can
// read it without the adapter's load-time side effects.
const nativeWorkerReady = new Map<string, boolean>()

export function setNativeWorkerReady(profile: string | null | undefined, ready: boolean): void {
  nativeWorkerReady.set(String(profile ?? '').trim() || 'default', ready)
}

export function isNativeWorkerReady(profile: string | null | undefined): boolean {
  return nativeWorkerReady.get(String(profile ?? '').trim() || 'default') === true
}

/**
 * This window booted on the native transport (no hermes serve, no socket) and
 * `profile` is served by its local stdio worker. Such a scope has no socket
 * state to mirror: its readiness is the worker's.
 */
export function isNativeLocalScope(connectionId?: string | null, profile?: string | null): boolean {
  // isAroDirectStdioActive first: it bails before reading $connection when no
  // native bridge exists (unit tests mock the session store without it).
  return isAroDirectStdioActive(connectionId, profile) && $connection.get()?.transport === 'aro-direct-stdio'
}
