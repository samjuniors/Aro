import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { resolveProfileDirectoryIdentity } from './provider-key-profile-identity.mjs'

export const PROVIDER_KEY_DIRECTORY = 'provider-keys-v1'

export function providerKeyProfileId(profileHome) {
  return createHash('sha256').update(resolveProfileDirectoryIdentity(profileHome)).digest('hex')
}

const PROFILE_ID = /^[a-f0-9]{64}$/u

export function providerKeyDirectoryExists(directory) {
  const info = fs.lstatSync(directory, { throwIfNoEntry: false })
  if (!info) return false

  if (!info.isDirectory() || info.isSymbolicLink() || fs.realpathSync.native(directory) !== directory) {
    throw new Error('The protected provider-key store is not a canonical directory.')
  }

  return true
}

/**
 * Remove only ciphertext/temp records whose filename is bound to one profile ID.
 * This is safe to call after the profile directory has already been deleted.
 */
export function removeProviderKeyRecords(directory, profileId) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory) || !PROFILE_ID.test(profileId)) {
    throw new Error('The protected provider-key cleanup target is invalid.')
  }

  let entries
  try {
    if (!providerKeyDirectoryExists(directory)) return 0
    entries = fs.readdirSync(directory, { withFileTypes: true })
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return 0
    }
    throw new Error('The protected provider-key records could not be removed.')
  }

  const prefix = `${profileId}-`
  let removed = 0

  for (const entry of entries) {
    if (!entry.name.startsWith(prefix) ||
        !(entry.name.endsWith('.dpapi') || entry.name.endsWith('.dpapi.owner') || entry.name.endsWith('.tmp'))) {
      continue
    }

    const file = path.join(directory, entry.name)
    try {
      const info = fs.lstatSync(file)
      if (!info.isFile() || info.isSymbolicLink()) {
        throw new Error('Unexpected protected provider-key record type.')
      }
      fs.unlinkSync(file)
      removed += 1
    } catch {
      throw new Error('The protected provider-key records could not be removed.')
    }
  }

  return removed
}

/** The caller holds the local deletion gate and has not dispatched DELETE yet. */
export function prepareProviderKeyProfilePurge(userData, profileHome) {
  const directory = path.join(userData, PROVIDER_KEY_DIRECTORY)
  const profileId = providerKeyProfileId(profileHome)

  return response => {
    if (response?.ok !== true || typeof response.path !== 'string' || !path.isAbsolute(response.path) ||
        path.relative(profileHome, response.path) !== '') return 0

    // Success from the backend alone is insufficient; the exact old directory
    // must be gone. A fresh directory at the same path owns a different ID.
    if (fs.lstatSync(profileHome, { throwIfNoEntry: false }) && providerKeyProfileId(profileHome) === profileId) return 0

    return removeProviderKeyRecords(directory, profileId)
  }
}
