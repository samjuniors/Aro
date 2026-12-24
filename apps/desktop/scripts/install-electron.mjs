// Electron 42 and later no longer download their binary from their own postinstall.
// Source builds (`olyqa desktop --source`), dev and E2E runs need it right after `npm ci`.
import { execFileSync } from 'node:child_process'
import { findPackageJSON } from 'node:module'
import path from 'node:path'

/** Null with `npm ci --omit=dev`, where nothing launches Electron. */
function electronManifest() {
  try {
    return findPackageJSON('electron', import.meta.url)
  } catch {
    return null
  }
}

const manifest = electronManifest()

if (manifest && !process.env.ELECTRON_SKIP_BINARY_DOWNLOAD) {
  execFileSync(process.execPath, [path.join(path.dirname(manifest), 'install.js')], { stdio: 'inherit' })
}
