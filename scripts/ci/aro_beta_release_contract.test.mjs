import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const identityFile = path.join(root, 'apps/desktop/product-identity.cjs')
const builderFile = path.join(root, 'apps/desktop/electron-builder.config.cjs')

function inspect(tag = '', variant = '') {
  const code = `const identity=require(${JSON.stringify(identityFile)}); const builder=require(${JSON.stringify(builderFile)}); console.log(JSON.stringify({identity,nsis:builder.nsis,feed:builder.publish,appId:builder.appId}))`
  const output = execFileSync(process.execPath, ['-e', code], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      ARO_RELEASE_REPOSITORY: '',
      HERMES_PAYLOAD_TAG: tag,
      HERMES_DESKTOP_VARIANT: variant,
      ARO_DESKTOP_VARIANT: variant,
      HERMES_BUILD_COMMIT: '',
      HERMES_CHANNEL_BUILD_REQUEST: ''
    }
  })
  return JSON.parse(output)
}

test('beta identity isolates app data and update feed from stable', () => {
  const stable = inspect()
  const beta = inspect('v1.0.0-beta.2')
  assert.equal(stable.identity.channel, 'latest')
  assert.equal(beta.identity.channel, 'beta')
  assert.equal(beta.identity.displayName, 'OLYQA Beta')
  assert.equal(beta.identity.appNamePascal, 'AroBeta')
  assert.equal(beta.identity.cliName, 'aro-beta')
  assert.notEqual(beta.appId, stable.appId)
  assert.notEqual(beta.identity.msixAppIdWithOrg, stable.identity.msixAppIdWithOrg)
  assert.equal(beta.feed[0].provider, 'github')
  assert.equal(beta.feed[0].owner, 'samjuniors')
  assert.equal(beta.feed[0].repo, 'Aro')
  assert.equal(beta.feed[0].channel, 'beta')
})

test('beta installer filenames keep the Aro artifact prefix, independent of productName label', () => {
  const beta = inspect('v1.0.0-beta.2')
  assert.equal(beta.nsis.artifactName, 'Aro-${version}-${arch}-setup.${ext}')
})

test('canary and stable remain on their separate channels', () => {
  assert.equal(inspect('v1.1.0+canary.20261117T120000Z').identity.channel, 'canary')
  assert.equal(inspect('v1.1.0').identity.channel, 'latest')
})

test('Store build does not accept a prerelease beta identity', () => {
  assert.throws(() => inspect('v1.0.0-beta.2', 'store'), /not eligible|only eligible|Store packaging/)
})

test('light beta also uses a separate update channel', () => {
  const beta = inspect('v1.0.0-beta.2', 'light')
  assert.equal(beta.identity.channel, 'light-beta')
  assert.equal(beta.identity.appNamePascal, 'AroLightBeta')
})

test('stable identity keeps the shipped app id, data folder and latest feed', () => {
  const stable = inspect('v1.0.0')
  assert.equal(stable.identity.channel, 'latest')
  assert.equal(stable.identity.displayName, 'OLYQA')
  assert.equal(stable.identity.appNamePascal, 'Aro')
  assert.equal(stable.identity.cliName, 'aro')
  assert.equal(stable.appId, 'com.samjuniors.aro')
  assert.equal(stable.nsis.artifactName, 'Aro-${version}-${arch}-setup.${ext}')
  assert.equal(stable.feed[0].provider, 'github')
  assert.equal(stable.feed[0].owner, 'samjuniors')
  assert.equal(stable.feed[0].repo, 'Aro')
  assert.equal(stable.feed[0].channel, 'latest')
})
