import fs from 'node:fs'
import path from 'node:path'

/**
 * Return a stable identity for one canonical profile directory.
 *
 * Windows file IDs survive a directory rename but change when the directory is
 * deleted and recreated at the same path. The canonical-path check also rejects
 * symlink/junction traversal before a DPAPI record can be selected.
 */
export function resolveProfileDirectoryIdentity(profileHome) {
  if (typeof profileHome !== 'string' || !path.isAbsolute(profileHome)) {
    throw new Error('The profile home is not a canonical Windows directory.')
  }

  let realHome
  let stat
  try {
    realHome = fs.realpathSync.native(profileHome)
    stat = fs.lstatSync(profileHome, { bigint: true })
  } catch {
    throw new Error('The profile home identity could not be verified.')
  }

  if (realHome !== profileHome || !stat.isDirectory() || stat.isSymbolicLink() ||
      stat.dev === 0n || stat.ino === 0n) {
    throw new Error('The profile home is not a canonical Windows directory.')
  }

  return `${stat.dev.toString(10)}:${stat.ino.toString(10)}`
}
