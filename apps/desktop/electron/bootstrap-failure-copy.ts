/**
 * User-facing copy for a failed first-run install (bootstrap).
 *
 * The install runner reports the manifest stage name that failed (see
 * electron/bootstrap-runner.ts and the stage manifests in scripts/install.ps1 /
 * scripts/install.sh) plus the raw error text. This module turns that into an
 * Error.message the install overlay can show verbatim: a plain lead sentence
 * naming the step in everyday words and what to do next, with the raw error on
 * a trailing "Details:" line.
 *
 * Pure module: no Electron imports, unit-tested next to it.
 */

/** Manifest stage name -> everyday label. Unknown names fall back to humanizeStageName. */
export const BOOTSTRAP_STAGE_LABELS: ReadonlyMap<string, string> = new Map([
  // scripts/install.ps1 manifest
  ['uv', 'Package installer'],
  ['git', 'Git'],
  ['node', 'Node.js'],
  ['system-packages', 'System packages'],
  ['repository', 'Download OLYQA'],
  ['python', 'Python runtime'],
  ['venv', 'Python environment'],
  ['dependencies', 'Python packages'],
  ['node-deps', 'Browser tool packages'],
  ['desktop', 'Desktop app build'],
  ['platform-sdks', 'Platform tools'],
  ['configure', 'Settings'],
  ['config-templates', 'Settings templates'],
  ['path', 'olyqa command'],
  ['gateway', 'Background service'],
  ['bootstrap-marker', 'Finishing touches'],
  // scripts/install.sh manifest (names that differ from the Windows one)
  ['prerequisites', 'System prerequisites'],
  ['python-deps', 'Python packages'],
  ['config', 'Settings'],
  ['setup', 'Settings'],
  ['complete', 'Finishing touches']
])

/** `system-packages` -> `System packages`. */
export function humanizeStageName(stage: string): string {
  const words = stage.replace(/[-_]+/g, ' ').trim()

  return words ? words.charAt(0).toUpperCase() + words.slice(1) : ''
}

export function bootstrapStageLabel(stage: string | null | undefined): string | null {
  if (!stage) {
    return null
  }

  return BOOTSTRAP_STAGE_LABELS.get(stage) ?? humanizeStageName(stage)
}

/** Plain next step per failed stage; the default covers network-bound steps. */
const BOOTSTRAP_FAILURE_LEADS: ReadonlyMap<string, string> = new Map([
  ['repository', "OLYQA couldn't download its files. Check your internet connection, then try again."],
  ['prerequisites', "OLYQA couldn't get the tools it needs. Check your internet connection, then try again."],
  ['python-deps', "OLYQA couldn't install its packages. Check your internet connection, then try again."],
  ['dependencies', "OLYQA couldn't install its packages. Check your internet connection, then try again."]
])

/**
 * Build the Error.message for a failed bootstrap. First line is one plain
 * sentence with the next step; the raw error follows on its own "Details:" line.
 */
export function describeBootstrapFailure(failedStage: string | null | undefined, rawError: unknown): string {
  const label = bootstrapStageLabel(failedStage)

  const lead =
    (failedStage && BOOTSTRAP_FAILURE_LEADS.get(failedStage)) ||
    (label
      ? `Setup stopped at "${label}". Close any other OLYQA windows, then try again.`
      : 'Setup stopped before it finished. Close any other OLYQA windows, then try again.')

  const details = typeof rawError === 'string' && rawError.trim() ? rawError.trim() : 'unknown error'

  return `${lead}\nDetails: ${details}`
}

/**
 * Error.message for an installed Hermes with a piece missing (source tree,
 * Python environment). The renderer's install overlay offers the Repair install
 * button ('hermes:bootstrap:repair'), so the copy points there. `whatIsMissing`
 * names the missing part and its path, e.g. "Python environment missing at /x".
 */
export function missingInstallPartMessage(whatIsMissing: string): string {
  return (
    "Part of OLYQA's installation is missing (it may have been deleted or quarantined by antivirus). " +
    'Choose Repair install below to put it back — your chats and settings are not affected. ' +
    `Details: ${whatIsMissing}`
  )
}
