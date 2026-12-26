import { randomUUID } from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'

import type { safeStorage } from 'electron'

import { isProviderKeySlot, isProviderKeyValue } from './provider-key-pipe'
import {
  PROVIDER_KEY_DIRECTORY,
  providerKeyDirectoryExists,
  providerKeyProfileId,
  removeProviderKeyRecords
} from './provider-key-vault-files.mjs'

const FILE_LIMIT = 1024 * 1024

const errors = {
  unavailable: 'Windows secure provider credential storage is unavailable.',
  unreadable: 'The protected provider credential record could not be opened.',
  invalid: 'The provider credential slot or value is invalid.',
  write: 'The protected provider credential record could not be verified or saved.',
  conflict: 'A protected provider credential differs from the legacy entry; no legacy entries were removed.'
}

/**
 * Main-process-only storage. The caller binds this to a canonical, trusted
 * local profile home and supplies credential slots from the provider catalog,
 * not from IPC payloads. Never export this object through preload. One main
 * process serializes writes; there is no process-wide plaintext cache.
 */
export function openWindowsProviderKeyVault(
  userData: string,
  canonicalProfileHome: string,
  providerSlots: ReadonlySet<string>,
  storage: Pick<typeof safeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>
) {
  let available = false

  try {
    available = process.platform === 'win32' && process.type === 'browser' && storage.isEncryptionAvailable()
  } catch {
    // Electron/DPAPI errors must not cross the boundary as diagnostic data.
  }

  if (!available) {
    throw new Error(errors.unavailable)
  }

  if (!path.isAbsolute(userData) || !path.isAbsolute(canonicalProfileHome)) {
    throw new Error(errors.invalid)
  }

  // Bind records to the underlying Windows directory identity, not its path.
  // A rename preserves the file ID; deleting and recreating the same path does not.
  // The helper also rejects symlink/junction traversal before selecting a record.
  const profileId = providerKeyProfileId(canonicalProfileHome)
  const directory = path.join(userData, PROVIDER_KEY_DIRECTORY)
  const slots = new Set(providerSlots)

  function recordPath(slot: string): string {
    if (!isProviderKeySlot(slot) || !slots.has(slot)) {
      throw new Error(errors.invalid)
    }

    // Windows device names and path aliases cannot be credential filenames.
    return path.join(directory, `${profileId}-${slot}.dpapi`)
  }

  function tagged(slot: string, value: string): string {
    return JSON.stringify([1, profileId, slot, value])
  }

  function decode(slot: string, ciphertext: Buffer): string {
    const record: unknown = JSON.parse(storage.decryptString(ciphertext))

    if (
      !Array.isArray(record) ||
      record.length !== 4 ||
      record[0] !== 1 ||
      record[1] !== profileId ||
      record[2] !== slot ||
      !isProviderKeyValue(record[3])
    ) {
      throw new Error(errors.unreadable)
    }

    return record[3]
  }

  function readRecord(file: string): Buffer | null {
    if (providerKeyProfileId(canonicalProfileHome) !== profileId) {
      throw new Error(errors.unreadable)
    }

    if (!providerKeyDirectoryExists(directory)) {
      return null
    }

    const info = fs.lstatSync(file, { throwIfNoEntry: false })

    if (!info) {
      return null
    }

    if (!info.isFile() || info.nlink !== 1 || info.size === 0 || info.size > FILE_LIMIT) {
      throw new Error(errors.unreadable)
    }

    const data = fs.readFileSync(file)

    if (data.length !== info.size) {
      throw new Error(errors.unreadable)
    }

    return data
  }

  function ownerPath(slot: string): string {
    return recordPath(slot) + '.owner'
  }

  function ownerTag(slot: string): string {
    return JSON.stringify(['aro-provider-key-owner', 1, profileId, slot])
  }

  function inspect(slot: string): { managed: boolean; key: string | null } {
    try {
      const owner = readRecord(ownerPath(slot))
      const record = readRecord(recordPath(slot))

      if (!owner && !record) {
        return { managed: false, key: null }
      }

      // Key-only records from the experimental format are not proof of current
      // ownership. Do not adopt, reveal, erase, or silently fall back from them.
      if (!owner || storage.decryptString(owner) !== ownerTag(slot)) {
        throw new Error(errors.unreadable)
      }

      return { managed: true, key: record ? decode(slot, record) : null }
    } catch {
      throw new Error(errors.unreadable)
    }
  }

  function read(slot: string): string | null {
    return inspect(slot).key
  }

  function status(slot: string): { managed: boolean; configured: boolean } {
    const { managed, key } = inspect(slot)

    return { managed, configured: key !== null }
  }

  function persist(file: string, ciphertext: Buffer): void {
    const temp = file + '.' + randomUUID() + '.tmp'
    let tempCreated = false

    try {
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
      providerKeyDirectoryExists(directory)
      const fd = fs.openSync(temp, 'wx', 0o600)
      tempCreated = true

      try {
        fs.writeFileSync(fd, ciphertext)
        fs.fsyncSync(fd)
      } finally {
        fs.closeSync(fd)
      }

      fs.renameSync(temp, file)
      tempCreated = false
    } finally {
      if (tempCreated) {
        // Even a failed cleanup leaves only ciphertext in this file.
        try {
          fs.unlinkSync(temp)
        } catch {
          // Preserve the sanitized write failure.
        }
      }
    }
  }

  function write(slot: string, value: string): void {
    const file = recordPath(slot)

    if (!isProviderKeyValue(value)) {
      throw new Error(errors.invalid)
    }

    const prior = inspect(slot)

    if (prior.key === value) {
      return
    }

    try {
      const ciphertext = storage.encryptString(tagged(slot, value))

      if (!ciphertext.length || ciphertext.length > FILE_LIMIT || decode(slot, ciphertext) !== value) {
        throw new Error(errors.write)
      }

      if (!prior.managed) {
        // Publish and verify the sticky owner before the first key. Interruption
        // after this point leaves a managed empty slot, never an implicit fallback.
        const tag = ownerTag(slot)
        const marker = storage.encryptString(tag)

        if (!marker.length || marker.length > FILE_LIMIT || storage.decryptString(marker) !== tag) {
          throw new Error(errors.write)
        }

        persist(ownerPath(slot), marker)

        if (!status(slot).managed) {
          throw new Error(errors.write)
        }
      }

      persist(file, ciphertext)

      if (read(slot) !== value) {
        throw new Error(errors.write)
      }
    } catch {
      throw new Error(errors.write)
    }
  }

  function remove(slot: string): boolean {
    if (read(slot) === null) {
      return false
    }

    try {
      // The encrypted owner is not a credential and survives removal.
      fs.unlinkSync(recordPath(slot))
    } catch {
      throw new Error(errors.write)
    }

    return true
  }

  /** Remove all ciphertext and interrupted-write files owned by this profile identity. */
  function removeProfile(): number {
    try {
      return removeProviderKeyRecords(directory, profileId)
    } catch {
      throw new Error(errors.write)
    }
  }

  /** Verify all entries before authorizing cleanup. A retry never overwrites a conflicting vault value. */
  function importLegacy(entries: ReadonlyMap<string, string>): void {
    for (const [slot, value] of entries) {
      const former = read(slot)

      if (!isProviderKeyValue(value)) {
        throw new Error(errors.invalid)
      }

      if (former !== null && former !== value) {
        throw new Error(errors.conflict)
      }
    }

    for (const [slot, value] of entries) {
      write(slot, value)
    }

    for (const [slot, value] of entries) {
      if (read(slot) !== value) {
        throw new Error(errors.write)
      }
    }
  }

  return { read, write, remove, status, removeProfile, importLegacy }
}
