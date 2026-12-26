// data-paths.mjs — the pure path-resolution core, shared by the desktop app
// (via data-paths.ts, a typed re-export) and the CI smoke driver (which runs
// under Node's type-stripping and therefore cannot import the app's
// extensionless TypeScript directly). No Electron imports here; only node:path and an
// existence probe (injectable for tests).
//
// data-paths.ts re-exports these names and adds the TypeScript-facing
// `HermesHomeOptions` interface. Keep the two in lockstep: every behavior in
// this file is exercised by data-paths.test.ts through the re-export.

import { existsSync } from 'node:fs'
import path from 'node:path'

/** A HERMES_HOME rooted inside a `profiles/` directory names the profile's
 * parent (the home), not the profile directory itself. */
function normalizeHermesHomeRoot(hermesHome, pathModule) {
  if (!hermesHome) {
    return hermesHome
  }
  const resolved = pathModule.resolve(String(hermesHome))
  const parent = pathModule.dirname(resolved)
  if (pathModule.basename(parent).toLowerCase() === 'profiles') {
    return pathModule.dirname(parent)
  }
  return resolved
}

// A pre-1.0.0 install updated in place keeps ~/.aro until ~/.olyqa exists (mirrors
// aro_constants._get_platform_default_hermes_home).
const LEGACY_HOME_MARKERS = ['config.yaml', '.env', 'state.db', 'hermes-agent']

export function platformDefaultHermesHome(home, env = process.env, platform = process.platform, pathExists = existsSync) {
  const suffix = env.HERMES_DATA_DIR_SUFFIX || ''
  const paths = platform === 'win32' ? path.win32 : path.posix
  const base = platform === 'win32' ? (env.LOCALAPPDATA || '').trim() || paths.join(home, 'AppData', 'Local') : home
  const dot = platform === 'win32' ? '' : '.'
  const current = paths.join(base, `${dot}olyqa`) + suffix
  const legacy = paths.join(base, `${dot}aro`) + suffix
  if (!pathExists(current) && LEGACY_HOME_MARKERS.some(marker => pathExists(paths.join(legacy, marker)))) {
    return legacy
  }
  return current
}

/** Upstream Hermes Agent sets a user-level HERMES_HOME. A home whose runtime is
 * an upstream checkout (hermes_cli without aro_cli) is not OLYQA's: adopting it
 * starts an incompatible backend and setup never gets past "Starting OLYQA…". */
export function isForeignHermesHome(hermesHome, pathExists, pathModule = path) {
  if (!hermesHome) {
    return false
  }
  const runtime = pathModule.join(normalizeHermesHomeRoot(hermesHome, pathModule), 'hermes-agent')
  return pathExists(pathModule.join(runtime, 'hermes_cli')) && !pathExists(pathModule.join(runtime, 'aro_cli'))
}

export function resolveDesktopUserData(defaultPath, env = process.env) {
  return env.HERMES_DESKTOP_USER_DATA_DIR
    ? path.resolve(env.HERMES_DESKTOP_USER_DATA_DIR)
    : defaultPath + (env.HERMES_DATA_DIR_SUFFIX || '')
}

export function resolveDesktopHermesHome({ home, env = process.env, platform = process.platform, readWindowsHome = () => null }) {
  const paths = platform === 'win32' ? path.win32 : path.posix
  if (env.HERMES_HOME) {
    return normalizeHermesHomeRoot(env.HERMES_HOME, paths)
  }
  // Fresh-install rehearsals must not touch the real Hermes home.
  if (env.HERMES_DESKTOP_USER_DATA_DIR) {
    return paths.join(paths.resolve(env.HERMES_DESKTOP_USER_DATA_DIR), 'hermes-home')
  }
  if (platform === 'win32' && env.HERMES_HOME === undefined) {
    // Explorer can miss setx changes. An explicit empty value opts out of that fallback.
    const registryHome = readWindowsHome()
    if (registryHome) {
      return normalizeHermesHomeRoot(registryHome, paths)
    }
  }
  const defaultHome = platformDefaultHermesHome(home, env, platform)
  return defaultHome
}
