import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { betaVersion, expectedBetaArtifact, inspectBetaArtifacts, inspectPackagedApp, requireMirrorTag, signatureGate } from './aro_beta_release_pack.mjs'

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

    const badFeeds = [
      [feed.replace('version: 1.0.0-beta.2', 'version: 1.0.0-beta.20'), /version does not match/],
      [`${feed}version: 1.0.0-beta.20\n`, /invalid beta\.yml/i],
      [feed.replace(`size: ${bytes.length}`, 'size: 1'), /size does not match/],
      [`${feed}  - url: other.exe\n`, /exactly one installer/],
      [`${feed}path: other.exe\nsha512: ${digest}\n`, /legacy path/],
      [`${feed}path: ${name}\nsha512: wrong\n`, /legacy SHA-512/],
    ]
    for (const [broken, reason] of badFeeds) {
      fs.writeFileSync(path.join(root, 'beta.yml'), broken)
      assert.match(inspectBetaArtifacts(root, 'v1.0.0-beta.2').join('\n'), reason)
    }
    fs.writeFileSync(path.join(root, 'beta.yml'), `${feed}path: ${name}\nsha512: ${digest}\n`)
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
    write('aro-public')
    assert.deepEqual(feedErrors(), ['Packaged updater points away from samjuniors/Aro'])
    write('OLYQA')
    assert.deepEqual(feedErrors(), [])
    for (const override of ['host: elsewhere.example', 'protocol: http', 'private: true', 'repo: aro-public']) {
      write('OLYQA')
      fs.appendFileSync(path.join(resources, 'app-update.yml'), `${override}\n`)
      assert.notEqual(feedErrors().length, 0, `accepted updater override: ${override}`)
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('candidate source must match the commit advertised by the mirror tag and recorded in the install stamp', t => {
  const scratch = fs.mkdtempDisposableSync(path.join(os.tmpdir(), 'aro-beta-source-'))
  t.after(() => scratch.remove())
  const git = (...args) => execFileSync('git', [
    '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', ...args
  ], { cwd: scratch.path, encoding: 'utf8' }).trim()
  git('init', '--quiet', '--initial-branch=AroMain')
  git('commit', '--quiet', '--allow-empty', '-m', 'candidate snapshot')
  const commit = git('rev-parse', 'HEAD')
  const tag = 'v1.0.0-beta.2'
  assert.throws(() => requireMirrorTag(tag, commit, scratch.path), /Cannot read/)
  git('tag', '-a', tag, '-m', 'beta fixture')
  assert.doesNotThrow(() => requireMirrorTag(tag, commit, scratch.path))
  git('commit', '--quiet', '--allow-empty', '-m', 'later snapshot')
  const later = git('rev-parse', 'HEAD')
  assert.throws(() => requireMirrorTag(tag, later, scratch.path), /does not match/)

  const resources = path.join(scratch.path, 'win-unpacked', 'resources')
  fs.mkdirSync(resources, { recursive: true })
  const stamp = path.join(resources, 'install-stamp.json')
  const stampErrors = () => inspectPackagedApp(scratch.path, betaVersion(tag), commit)
    .filter(message => message.includes('install stamp'))
  assert.notEqual(stampErrors().length, 0)
  fs.writeFileSync(stamp, JSON.stringify({ commit: later, dirty: false }))
  assert.notEqual(stampErrors().length, 0)
  fs.writeFileSync(stamp, JSON.stringify({ commit, dirty: true }))
  assert.notEqual(stampErrors().length, 0)
  fs.writeFileSync(stamp, JSON.stringify({ commit, dirty: false }))
  assert.deepEqual(stampErrors(), [])
})

test('signature check runs unless --allow-unsigned is passed explicitly', () => {
  const calls = []
  const verify = artifact => { calls.push(artifact) }
  assert.equal(signatureGate('a.exe', false, verify), 'signed')
  assert.deepEqual(calls, ['a.exe'])
  const failing = () => { throw new Error('Installer signature is not valid') }
  assert.throws(() => signatureGate('a.exe', false, failing), /not valid/)
  assert.equal(signatureGate('a.exe', true, failing), 'unsigned')
})
