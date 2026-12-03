/**
 * aro-migration.ts — Desktop implementation of non-destructive data directory migration.
 *
 * Implements ADR 0006 (Decision D-6):
 * - Copy-migrates config.yaml, .env, and state from source Hermes directory to target Aro directory.
 * - Idempotent (governed by .aro_migrated marker).
 * - Strictly non-destructive (source is never moved or deleted).
 * - Safe against read-only paths, spaces, and non-ASCII paths.
 */

import fs from 'node:fs'
import path from 'node:path'

import { PROVIDER_KEY_DIRECTORY } from './provider-key-vault-files.mjs'

export interface AroMigrationResult {
  status: 'success' | 'already_migrated' | 'no_source' | 'permission_denied' | 'error'
  source: string
  target: string
  copied: string[]
  error?: string
}

export const MIGRATION_MARKER_FILE = '.aro_migrated'

const MIGRATION_FILES = ['config.yaml', '.env', 'active_profile', 'hermes.db', 'state.db']
const MIGRATION_DIRS = ['sessions', 'memories', 'skills', 'cron', 'profiles']

const MANAGED_PROVIDER_MARKER = '.aro-openai-key-managed' // Synced with provider_key_legacy_policy.py.
const LEASE_LOCK_FILE = '.profile-reader.lock'
const LEASE_CLAIMS_DIR = '.profile-reader-claims'

const LOCAL_PROVIDER_STATE = new Set([
  MANAGED_PROVIDER_MARKER,
  '.env.write.lock',
  LEASE_LOCK_FILE,
  LEASE_CLAIMS_DIR,
  PROVIDER_KEY_DIRECTORY
])

function hasManagedProfileTree(home: string): boolean {
  // lstat treats even damaged or dangling markers (or active lease claims) as a denial, not as permission to copy.
  const hasActiveClaims = (dir: string): boolean => {
    const claimsDir = path.join(dir, LEASE_CLAIMS_DIR)

    if (!fs.lstatSync(claimsDir, { throwIfNoEntry: false })) {
      return false
    }

    try {
      return fs.readdirSync(claimsDir).length > 0
    } catch {
      return true
    }
  }

  const marked = (dir: string): boolean =>
    Boolean(fs.lstatSync(path.join(dir, MANAGED_PROVIDER_MARKER), { throwIfNoEntry: false })) || hasActiveClaims(dir)

  if (marked(home)) {
    return true
  }

  const profiles = path.join(home, 'profiles')

  try {
    return fs.readdirSync(profiles, { withFileTypes: true }).some(entry =>
      (entry.isDirectory() || entry.isSymbolicLink()) && marked(path.join(profiles, entry.name))
    )
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return false
    }

    throw error
  }
}

export function migrateHermesToAro(options: {
  sourceDir: string
  targetDir: string
}): AroMigrationResult {
  const { sourceDir, targetDir } = options

  const result: AroMigrationResult = {
    status: 'success',
    source: sourceDir,
    target: targetDir,
    copied: []
  }

  const markerPath = path.join(targetDir, MIGRATION_MARKER_FILE)

  if (fs.existsSync(markerPath)) {
    result.status = 'already_migrated'

    return result
  }

  if (!fs.existsSync(sourceDir)) {
    result.status = 'no_source'

    return result
  }

  try {
    if (hasManagedProfileTree(sourceDir) || hasManagedProfileTree(targetDir)) {
      result.status = 'error'
      result.error = 'Legacy data migration cannot copy or replace a profile managed by Aro’s Windows credential vault. Keep the existing profile or use a fresh one.'

      return result
    }
  } catch {
    result.status = 'error'
    result.error = 'Legacy data migration could not verify the local credential policy. Check the profile directories and retry.'

    return result
  }

  try {
    fs.mkdirSync(targetDir, { recursive: true })
  } catch (err: unknown) {
    result.status = 'permission_denied'
    result.error = err instanceof Error ? err.message : String(err)

    return result
  }

  const copied: string[] = []

  // Copy files
  for (const file of MIGRATION_FILES) {
    const srcFile = path.join(sourceDir, file)
    const tgtFile = path.join(targetDir, file)

    if (fs.existsSync(srcFile) && !fs.existsSync(tgtFile)) {
      try {
        fs.copyFileSync(srcFile, tgtFile, fs.constants.COPYFILE_EXCL)
        copied.push(file)
      } catch {
        // Non-fatal per-file copy error
      }
    }
  }

  // Copy directories
  for (const dir of MIGRATION_DIRS) {
    const srcSubdir = path.join(sourceDir, dir)
    const tgtSubdir = path.join(targetDir, dir)

    if (fs.existsSync(srcSubdir)) {
      try {
        fs.cpSync(srcSubdir, tgtSubdir, {
          recursive: true,
          errorOnExist: false,
          filter: entry => !LOCAL_PROVIDER_STATE.has(path.basename(entry).toLowerCase())
        })
        copied.push(dir)
      } catch {
        // Non-fatal per-directory copy error
      }
    }
  }

  result.copied = copied

  // Write marker
  try {
    fs.writeFileSync(
      markerPath,
      JSON.stringify(
        {
          source: sourceDir,
          timestamp: new Date().toISOString(),
          migratedItems: copied
        },
        null,
        2
      ),
      'utf8'
    )
  } catch (err: unknown) {
    result.error = err instanceof Error ? err.message : String(err)
  }

  return result
}
