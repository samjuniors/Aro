import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { betaVersion, expectedBetaArtifact, inspectBetaArtifacts, inspectPackagedApp } from './aro_beta_release_pack.mjs'

test('beta version must be strictly named', () => {
  assert.equal(betaVersion('v1.0.0-beta.2'), '1.0.0-beta.2')
  for (const invalid of ['v1.0.0', 'v1.0.0-beta.0', '1.0.0-beta.2', 'v1.0.0+canary.today']) {
    assert.throws(() => betaVersion(invalid))
  }
})

test('candidate inspector binds feed, hash, filename and channel', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-beta-contract-'))
  try {
    const name = expectedBetaArtifact('1.0.0-beta.2')
    const bytes = Buffer.alloc(1_000_001, 0x41)
    fs.writeFileSync(path.join(root, name), bytes)
    fs.writeFileSync(path.join(root, name + '.blockmap'), 'blockmap')
    const digest = createHash('sha512').update(bytes).digest('base64')
    const feed = `version: 1.0.0-beta.2\nfiles:\n  - url: ${name}\n    sha512: ${digest}\n    size: ${bytes.length}\n`
    fs.writeFileSync(path.join(root, 'beta.yml'), feed)
    assert.deepEqual(inspectBetaArtifacts(root, 'v1.0.0-beta.2'), [])

    fs.writeFileSync(path.join(root, 'latest.yml'), 'version: 0.0.0\n')
    assert.match(inspectBetaArtifacts(root, 'v1.0.0-beta.2').join('\n'), /latest.yml/)
    fs.unlinkSync(path.join(root, 'latest.yml'))

    fs.writeFileSync(path.join(root, 'beta.yml'), feed.replace('sha512: ' + digest, 'sha512: fake'))
    assert.match(inspectBetaArtifacts(root, 'v1.0.0-beta.2').join('\n'), /SHA-512/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('packaged verifier refuses missing embedded version and updater config', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-beta-unpacked-'))
  try {
    const errors = inspectPackagedApp(dir, '1.0.0-beta.2')
    assert.ok(errors.some(message => message.includes('app.asar')))
    assert.ok(errors.some(message => message.includes('app-update.yml')))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('packaged updater must point at the public mirror, not the private repo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-beta-feed-'))
  const resources = path.join(dir, 'win-unpacked', 'resources')
  fs.mkdirSync(resources, { recursive: true })
  const write = repo => fs.writeFileSync(path.join(resources, 'app-update.yml'), `provider: github\nowner: samjuniors\nrepo: ${repo}\nchannel: beta\n`)
  const feedErrors = () => inspectPackagedApp(dir, '1.0.0-beta.2').filter(message => message.includes('updater'))
  try {
    write('Aro')
    assert.deepEqual(feedErrors(), ['Packaged updater points away from samjuniors/aro-public'])
    write('aro-public')
    assert.deepEqual(feedErrors(), [])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
