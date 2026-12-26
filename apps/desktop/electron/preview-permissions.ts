// What a page in the Browser tab may use without asking. Electron grants every permission when a session has no
// handler, so any website opened there had the camera, microphone, location and clipboard.

const HARMLESS = new Set([
  'automatic-fullscreen',
  'clipboard-sanitized-write',
  'fullscreen',
  'mediaKeySystem',
  'pointerLock',
  'storage-access',
  'top-level-storage-access'
])

const LOOPBACK = /^(localhost|.+\.localhost|127(?:\.\d{1,3}){3}|\[::1\])$/

/** Pages served from this machine are the user's own project, so they keep full access. */
export function allowsPreviewPermission(permission: string, requestingUrl: string): boolean {
  if (HARMLESS.has(permission)) {
    return true
  }

  try {
    const { hostname, protocol } = new URL(requestingUrl)

    return /^https?:$/.test(protocol) && LOOPBACK.test(hostname)
  } catch {
    return false
  }
}
