import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { PROVIDER_KEY_DIRECTORY, prepareProviderKeyProfilePurge, providerKeyProfileId, removeProviderKeyRecords } from '../electron/provider-key-vault-files.mjs'

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aro-provider-vault-files-'))
}

test('removes only records and interrupted writes for the requested profile identity', () => {
  const root = tempRoot()
  try {
    const directory = path.join(root, 'provider-keys-v1')
    fs.mkdirSync(directory)
    const profileId = 'a'.repeat(64)
    const otherProfileId = 'b'.repeat(64)
    const ownRecord = `${profileId}-OPENAI_API_KEY.dpapi`
    const ownTemp = `${profileId}-ANTHROPIC_API_KEY.dpapi.12345678.tmp`
    const otherRecord = `${otherProfileId}-OPENAI_API_KEY.dpapi`
    const unrelated = 'not-a-provider-key.txt'

    for (const name of [ownRecord, ownTemp, otherRecord, unrelated]) {
      fs.writeFileSync(path.join(directory, name), 'ciphertext-fixture')
    }

    assert.equal(removeProviderKeyRecords(directory, profileId), 2)
    assert.equal(fs.existsSync(path.join(directory, ownRecord)), false)
    assert.equal(fs.existsSync(path.join(directory, ownTemp)), false)
    assert.equal(fs.existsSync(path.join(directory, otherRecord)), true)
    assert.equal(fs.existsSync(path.join(directory, unrelated)), true)
    assert.equal(removeProviderKeyRecords(directory, profileId), 0)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('missing vault directory is an idempotent no-op', () => {
  const root = tempRoot()
  try {
    assert.equal(removeProviderKeyRecords(path.join(root, 'missing'), 'c'.repeat(64)), 0)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('rejects invalid identities and non-canonical vault directories', () => {
  const root = tempRoot()
  try {
    const directory = path.join(root, 'vault')
    fs.mkdirSync(directory)
    assert.throws(() => removeProviderKeyRecords(directory, 'not-a-profile-id'), /target is invalid/)
    assert.throws(() => removeProviderKeyRecords('relative-vault', 'c'.repeat(64)), /target is invalid/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('rejects a vault directory that is a junction', t => {
  const root = tempRoot()
  try {
    const target = path.join(root, 'target')
    const link = path.join(root, 'link')
    fs.mkdirSync(target)
    try {
      fs.symlinkSync(target, link, 'junction')
    } catch (error) {
      if (error && ['EPERM', 'EACCES', 'UNKNOWN'].includes(error.code)) {
        t.skip('Windows symlink/junction creation is not permitted in this environment')
        return
      }
      throw error
    }

    assert.throws(() => removeProviderKeyRecords(link, 'd'.repeat(64)), /could not be removed/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


test('purges the old identity only after confirmed local profile deletion', () => {
  const root = fs.realpathSync.native(tempRoot())
  try {
    const home = path.join(root, 'profile')
    const remoteNamesake = path.join(root, 'other', 'profile')
    const moved = path.join(root, 'moved')
    const directory = path.join(root, PROVIDER_KEY_DIRECTORY)
    fs.mkdirSync(home)
    fs.mkdirSync(remoteNamesake, { recursive: true })
    fs.mkdirSync(directory)
    const makeRecord = profile => {
      const record = path.join(directory, providerKeyProfileId(profile) + '-OPENAI_API_KEY.dpapi')
      fs.writeFileSync(record, 'ciphertext-fixture', { flag: 'wx' })
      return record
    }
    const old = makeRecord(home)
    const other = makeRecord(remoteNamesake)
    const purge = prepareProviderKeyProfilePurge(root, home)
    assert.equal(purge({ ok: true, path: home }), 0)

    // Keep the old directory around during recreation to avoid filesystem ID reuse.
    fs.renameSync(home, moved)
    fs.mkdirSync(home)
    const recreated = makeRecord(home)
    assert.equal(purge({ ok: false, path: home }), 0)
    assert.equal(purge({ ok: true, path: remoteNamesake }), 0)
    assert.equal(purge({ ok: true, path: 'profile' }), 0)
    assert.equal(fs.existsSync(old), true)

    // Settle the old profile's deletion and then accept the matching reply.
    fs.rmdirSync(moved)
    assert.equal(purge({ ok: true, path: home }), 1)
    assert.equal(fs.existsSync(old), false)
    assert.equal(fs.existsSync(other), true)
    assert.equal(fs.existsSync(recreated), true)
    assert.equal(purge({ ok: true, path: home }), 0)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
