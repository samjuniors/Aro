import { atom } from 'nanostores'

import { $connection } from '@/store/session'

// Kept free of load-time side effects: store/gateway.ts consults this on every
// request, so it must not drag adapters/runtime (and its computed atoms) in.

export type AroLocalTransportMode = 'direct-stdio' | 'hermes-serve'

// Matches main's default until runtime.getTransportMode() answers.
export const $preferredLocalTransport = atom<AroLocalTransportMode>('direct-stdio')

/** True when a local request should go over the Aro direct-stdio worker instead of the Hermes WebSocket. */
export function isAroDirectStdioActive(connectionId?: string | null): boolean {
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

  // Main refused a request because a remote backend is active: until the
  // connection resolves, the null descriptor is not evidence of local mode.
  if (remoteReportedByMain && !$connection.get()) {
    return false
  }

  return $connection.get()?.mode !== 'remote'
}

const REMOTE_REFUSAL_RE = /remote backend is active/
let remoteReportedByMain = false

/**
 * A direct-stdio request, or undefined when main refused it because a remote
 * backend is active (a request issued before `$connection` resolved at boot).
 * The caller then falls through to its gateway path.
 */
export async function requestAroDirect<T>(payload: {
  method: string
  params: Record<string, unknown>
  profile: string
  timeoutMs?: number
}): Promise<{ result: T } | undefined> {
  try {
    return { result: await window.hermesDesktop!.aroRuntime!.request<T>(payload) }
  } catch (error) {
    if (!REMOTE_REFUSAL_RE.test(error instanceof Error ? error.message : String(error))) {
      throw error
    }

    remoteReportedByMain = true

    return undefined
  }
}
