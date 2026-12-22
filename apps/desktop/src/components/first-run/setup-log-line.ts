/**
 * The setup screen's "Show details" view is for people, not for support: it
 * hides the installer's machine-readable stage lines (JSON) and the bootstrap's
 * own bookkeeping (cache paths, run-log paths). Copying the log still copies
 * every line, and the full run log stays on disk.
 */
const BOOKKEEPING = [
  /^\[bootstrap\] starting at /,
  /^\[bootstrap\] fetching /,
  /^\[bootstrap\] saved to /,
  /^\[bootstrap\] existing checkout detected /
]

function isProtocolJson(line: string): boolean {
  if (!line.startsWith('{') || !line.endsWith('}')) {
    return false
  }

  try {
    const value: unknown = JSON.parse(line)

    return typeof value === 'object' && value !== null && !Array.isArray(value)
  } catch {
    return false
  }
}

export function isSetupLogLineShown(line: string): boolean {
  const text = line.trim()

  return text.length > 0 && !isProtocolJson(text) && !BOOKKEEPING.some(pattern => pattern.test(text))
}
