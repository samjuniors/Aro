// @ts-check
// Release builds turn off the EnableNodeCliInspectArguments fuse, and
// Playwright's _electron.launch drives the app through --inspect: against a
// shipped binary it waits out its whole launch timeout while the app itself
// boots fine. Flip the fuse back on for the binary under test only (same as
// apps/desktop/e2e/allow-inspect.ts); shipped builds keep it off.
//
// The driver checkout does not install apps/desktop's devDependencies, so
// @electron/fuses is resolved from the installed checkout that packaged this
// binary (its electron-builder pulled it in), falling back to the driver's own.
'use strict'

const path = require('node:path')
const { createRequire } = require('node:module')

/** @param {string[]} roots */
function loadFuses(roots) {
  for (const root of roots) {
    try {
      return createRequire(path.join(root, 'apps', 'desktop', 'package.json'))('@electron/fuses')
    } catch {}
  }
  try { return require('@electron/fuses') } catch {}
  return null
}

/**
 * @param {string} executable packaged app binary (not the electron npm dist)
 * @param {string[]} roots installed checkouts to resolve @electron/fuses from
 * @param {(msg: string) => void} log
 */
async function allowInspect(executable, roots, log) {
  const fuses = loadFuses(roots)
  if (!fuses) {
    log(`[inspect-fuse] @electron/fuses not found under ${roots.join(', ') || '(no roots)'}; launching unchanged (a release binary will time out)`)
    return
  }
  await fuses.flipFuses(executable, {
    version: fuses.FuseVersion.V1,
    // Rewriting the fuse wire invalidates a macOS ad-hoc signature.
    resetAdHocDarwinSignature: process.platform === 'darwin',
    [fuses.FuseV1Options.EnableNodeCliInspectArguments]: true,
  })
  log(`[inspect-fuse] enabled --inspect on ${executable}`)
}

module.exports = { allowInspect }
