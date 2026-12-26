// The desktop product identity — THE single source for every name-shaped
// value a variant owns. ARO_DESKTOP_VARIANT=light builds "OLYQA Light",
// the remote-only client; everything else is full "OLYQA".
// (Legacy HERMES_DESKTOP_VARIANT is still honored.)
//
// OLYQA rebrand (Dec 2026): only the DISPLAY name moved to OLYQA. Every
// install-identity value keeps its pre-rebrand Aro spelling on purpose, so
// builds already on users' machines update in place and keep their state:
//   appId / msixAppIdWithOrg   OS identity, NSIS upgrade GUID, update feed
//   appNamePascal              userData folder and single-instance lock
//   artifactNamePascal         release file names the feed and installers expect
//   cliName                    the old `aro` command name (bundled builds also publish `olyqa`)
// package.json "productName" stays "Aro" for the same reason: Electron names
// the stable userData folder after it before main.ts runs.
//
// Consumed at build time by electron-builder.config.cjs (packaging
// identity). electron/product-identity.ts is the typed runtime accessor.
// @ts-check
/// <reference types="node" />
'use strict'

const variants = {
  '': { display: 'OLYQA', kebab: 'aro', pascal: 'Aro' },
  light: {
    display: 'OLYQA Light',
    kebab: 'aro-light',
    pascal: 'AroLight'
  },
  bundled: {
    display: 'OLYQA Agent',
    kebab: 'aro-bundled',
    pascal: 'AroBundled'
  }
}

const variant = process.env.ARO_DESKTOP_VARIANT || process.env.HERMES_DESKTOP_VARIANT || ''
if (!['', 'light', 'bundled', 'store'].includes(variant)) {
  throw new Error(`Unknown ARO_DESKTOP_VARIANT ${variant}. expected one of (empty), light, bundled, store`)
}

// 'store' is a Store-submission packaging identity layered on the bundled
// variant: same Electron app (displayName/appId/appNamePascal -> shared
// userData + single-instance lock with the out-of-store install), different
// MSIX package identity. The Store re-signs on submission.
const store = variant === 'store'
const light = variant === 'light'
const name = variants[store ? 'bundled' : (variant || '')]

// The electron-updater feed channel this build PUBLISHES to. A canary
// tag (vX.Y.Z+canary.YYYYMMDDTHHMMSSZ) writes canary.yml / light-canary.yml;
// stable tags write latest.yml / light.yml. Keyed on the payload tag so
// the one release workflow serves both channels — a canary build can
// never overwrite the stable feed file, and vice versa.
const tag = process.env.HERMES_PAYLOAD_TAG || ''
const canary = /\+canary\.20\d{6}T\d{6}Z$/.test(tag)
const beta = /^v\d+\.\d+\.\d+-beta\.[1-9]\d*$/.test(tag)

// Nonstable installs own their package family and local desktop state. The
// seven-character commit suffix also names the CLI and fits MSIX's name cap.
const buildCommitEnv = process.env.HERMES_BUILD_COMMIT || ''
const buildCommit = /^[a-f0-9]{40}$/.test(buildCommitEnv) ? buildCommitEnv.slice(0, 7) : null
const displayName = buildCommit
  ? `${name.display} ${buildCommit}`
  : canary
    ? `${name.display} Canary`
    : beta
      ? `${name.display} Beta`
      : name.display

const kebabSuffix = buildCommit ? `-${buildCommit}` : canary ? '-canary' : beta ? '-beta' : ''
const pascalSuffix = buildCommit ? `Commit${buildCommit}` : canary ? 'Canary' : beta ? 'Beta' : ''
const cliName = `${light ? 'aro-light' : 'aro'}${kebabSuffix}`
if (store && (canary || beta || buildCommit)) {
  throw new Error('Store packaging is only eligible for stable releases')
}

/** @typedef {import("./product-identity.d.cts")} ProductIdentity */

/** @type {ProductIdentity} */
const identity = {
  store,
  light,
  displayName,
  appId: `com.samjuniors.${name.kebab}${kebabSuffix}`,
  // Store and commit builds do not publish a release feed.
  channel: store || buildCommit ? null : light ? (canary ? 'light-canary' : beta ? 'light-beta' : 'light') : (canary ? 'canary' : beta ? 'beta' : 'latest'),
  appNamePascal: `${name.pascal}${pascalSuffix}`,
  artifactNamePascal: name.pascal,
  windowsExecutableName: kebabSuffix ? cliName : displayName,
  cliName,
  msixAppIdWithOrg: `Samjuniors.${name.pascal}${pascalSuffix}`,
  ...(store
    ? {
        storeMsix: {
          // samjuniors must register its own Partner Center publisher
          // identity before a Store submission; the upstream Nous Research
          // values (kept here for reference) are:
          //   identityName: 'NousResearchInc.HermesAgent'
          //   publisher: 'CN=EE6D86E4-606F-4E38-B940-AD7248C9D519'
          //   publisherDisplayName: 'Nous Research Inc.'
          // Partner Center > Product identity gives these three values.
          identityName: process.env.OLYQA_STORE_IDENTITY_NAME || 'Samjuniors.AroAgent',
          publisher: process.env.OLYQA_STORE_PUBLISHER || 'CN=SAMJUNIORS-PARTNER-CENTER-PLACEHOLDER',
          publisherDisplayName: process.env.OLYQA_STORE_PUBLISHER_DISPLAY_NAME || 'samjuniors'
        }
      }
    : {})
}

const { channelBuildRequest } = require('../../scripts/msix-shared.mjs')
const request = channelBuildRequest()

// A channel created with --branding stable copies stable's identity, so it IS
// the regular app. It must also run like one: a token would make the runtime
// pin a userData dir and single-instance lock that installed stable doesn't use.
// The updater reads the token from the stamped request, not from this export.
const officialChannel =
  request !== null &&
  ['appId', 'displayName', 'appNamePascal', 'artifactNamePascal', 'windowsExecutableName', 'cliName', 'msixAppIdWithOrg'].every(
    key => request.identity[key] === identity[key]
  )

module.exports = !request
  ? identity
  : Object.freeze(
      officialChannel
        ? { ...identity, channel: request.channel }
        : { ...request.identity, store: false, light: false, channel: request.channel }
    )
