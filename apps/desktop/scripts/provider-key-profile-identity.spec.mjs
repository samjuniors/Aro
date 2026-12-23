import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { resolveProfileDirectoryIdentity } from '../electron/provider-key-profile-identity.mjs'

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aro-provider-profile-identity-'))
}

test('profile identity is stable across rename and changes after same-path recreation', () => {
  const root = tempRoot()
  try {
    const home = path.join(root, 'profile')
    const renamed = path.join(root, 'renamed')
    fs.mkdirSync(home)

    const originalIdentity = resolveProfileDirectoryIdentity(fs.realpathSync.native(home))
    assert.equal(resolveProfileDirectoryIdentity(fs.realpathSync.native(home)), originalIdentity)

    fs.renameSync(home, renamed)
    assert.equal(resolveProfileDirectoryIdentity(fs.realpathSync.native(renamed)), originalIdentity)

    fs.rmSync(renamed, { recursive: true, force: true })
    fs.mkdirSync(renamed)
    assert.notEqual(resolveProfileDirectoryIdentity(fs.realpathSync.native(renamed)), originalIdentity)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('profile identity rejects a non-canonical path', () => {
  const root = tempRoot()
  try {
    const home = path.join(root, 'profile')
    fs.mkdirSync(home)
    const nonCanonical = `${root}\\unused\\..\\profile`
    assert.throws(() => resolveProfileDirectoryIdentity(nonCanonical), /canonical Windows directory/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('profile identity rejects a symlink or junction profile home', t => {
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

    assert.throws(() => resolveProfileDirectoryIdentity(link), /canonical Windows directory/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
