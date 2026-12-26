/**
 * Legacy iframe capability policy.
 *
 * The external Skills Hub docs iframe has been removed/hidden in OLYQA builds,
 * so the origin allowlist is intentionally empty and every guest frame stays
 * denied for window.open and clipboard-write carve-outs.
 */

/** External Hermes docs iframe carve-outs are disabled in OLYQA builds. */
export const HERMES_HUB_ORIGIN = ''
/** External GitHub Pages docs mirror carve-out is disabled in OLYQA builds. */
export const HERMES_HUB_FALLBACK_ORIGIN = ''

const HUB_ORIGINS = new Set<string>()

/**
 * Exact-origin membership — `origin` comes from the frame's own `origin`
 * property (URL parsing), never from a string we control. `new URL(...).origin`
 * is `null` for sandboxed frames and unique for `data:` URLs, so those can
 * never alias the hub.
 */
export function isHermesHubOrigin(origin: string | null | undefined): boolean {
  return typeof origin === 'string' && HUB_ORIGINS.has(origin)
}

/** The URL schemes a trusted hub frame may delegate to the OS browser. */
const HUB_EXTERNAL_SCHEMES = new Set(['http:', 'https:', 'mailto:'])

/**
 * May a trusted-origin window.open request be handed to the audited external
 * opener? http/https/mailto only — the same allowlist `openExternalUrl` in
 * external-open.ts enforces; anything else (file:, javascript:, custom
 * schemes) stays denied with no side effect.
 */
export function isHermesHubExternalUrl(url: string): boolean {
  try {
    return HUB_EXTERNAL_SCHEMES.has(new URL(url).protocol)
  } catch {
    return false
  }
}

/**
 * May the requesting frame use the Chromium clipboard-sanitized-write
 * permission? Only the exact hub origins, and ONLY the write direction —
 * clipboard reads from embedded web content stay denied everywhere.
 */
export function isHermesHubClipboardWrite(origin: string | null | undefined): boolean {
  return isHermesHubOrigin(origin)
}
