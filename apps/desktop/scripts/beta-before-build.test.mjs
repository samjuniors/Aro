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

test('strict stable NSIS candidate opts out of the MSIX release manifest', () => {
  assert.equal(shouldStageReleaseManifest('v1.0.0', { ARO_STABLE_NSIS_ONLY: '1' }), false)
  assert.equal(shouldStageReleaseManifest('v12.3.40', { ARO_STABLE_NSIS_ONLY: '1' }), false)
})

test('stable NSIS opt-out refuses beta, canary, missing or malformed identities', () => {
  for (const tag of ['', 'v1.0.0-beta.2', 'v1.0.0+canary.20261117T000000Z', 'v01.0.0', '1.0.0', 'v1.0']) {
    assert.throws(() => shouldStageReleaseManifest(tag, { ARO_STABLE_NSIS_ONLY: '1' }), /strict stable release tag/)
  }
  assert.throws(() => shouldStageReleaseManifest('v1.0.0', { ARO_STABLE_NSIS_ONLY: '1', ARO_BETA_NSIS_ONLY: '1' }), /mutually exclusive/)
})
