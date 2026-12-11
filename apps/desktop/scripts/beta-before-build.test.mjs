import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldStageReleaseManifest } from './before-build.mjs'

test('native stable and canary MSIX manifests remain mandatory', () => {
  assert.equal(shouldStageReleaseManifest('', {}), false)
  assert.equal(shouldStageReleaseManifest('v1.0.0', {}), true)
  assert.equal(shouldStageReleaseManifest('v1.0.0+canary.20261117T000000Z', {}), true)
})

test('strict beta NSIS candidate opts out of incompatible MSIX release manifest', () => {
  assert.equal(shouldStageReleaseManifest('v1.0.0-beta.2', { ARO_BETA_NSIS_ONLY: '1' }), false)
  assert.equal(shouldStageReleaseManifest('v1.0.0-beta.2', {}), true)
})

test('NSIS opt-out refuses stable, missing or malformed beta identities', () => {
  for (const tag of ['', 'v1.0.0', 'v1.0.0-beta.0', 'v1.0.0-beta.2bad']) {
    assert.throws(() => shouldStageReleaseManifest(tag, { ARO_BETA_NSIS_ONLY: '1' }), /strict beta release tag/)
  }
})
