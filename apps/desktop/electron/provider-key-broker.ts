import { type ChildProcess, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import type { safeStorage } from 'electron'

import { AroRuntimeWorkerError, isValidAroProfileName } from './aro-runtime-supervisor'
import { answerProviderKeyImport } from './provider-key-pipe'
import { openWindowsProviderKeyVault } from './provider-key-vault'

export const OPENAI_VAULT_SLOT = 'OPENAI_API_KEY'
const MANAGED_MARKER = '.aro-openai-key-managed'
const MAX_DOTENV_BYTES = 1024 * 1024
const IMPORT_LINE_LIMIT = 144 * 1024
const COORDINATOR_TIMEOUT_MS = 15_000
const OPENAI_ENV_LINE_RE = /^\s*(?:export\s+)?OPENAI_API_KEY\s*=\s*\S/mu

export interface ProviderKeyStatusResult {
  supported: boolean
  managed: boolean
  configured: boolean
}

export function resolveProviderKeyHelperPath({
  appRoot,
  resourcesPath,
  isPackaged
}: {
  appRoot: string
  resourcesPath?: string
  isPackaged: boolean
}): string | null {
  const candidates =
    isPackaged && resourcesPath
      ? [path.join(resourcesPath, 'provider-key-prompt.exe')]
      : [path.join(appRoot, 'build', 'provider-key-prompt.exe')]

  for (const candidate of candidates) {
    try {
      const info = fs.lstatSync(candidate, { throwIfNoEntry: false })

      if (info && info.isFile() && !info.isSymbolicLink()) {
        return fs.realpathSync.native(candidate)
      }
    } catch {
      // Ignore inaccessible helper candidate; caller treats null as unavailable.
    }
  }

  return null
}

export function isLegacyOpenAISlotRetired(profileHome: string): boolean {
  try {
    return fs.lstatSync(path.join(profileHome, MANAGED_MARKER), { throwIfNoEntry: false }) !== undefined
  } catch {
    return true
  }
}

export function hasLegacyOpenAIDotenvAssignment(profileHome: string): boolean {
  const envPath = path.join(profileHome, '.env')

  try {
    const info = fs.lstatSync(envPath, { throwIfNoEntry: false })

    if (!info || !info.isFile() || info.isSymbolicLink()) {
      return false
    }

    if (info.size > MAX_DOTENV_BYTES) {
      return true
    }

    const content = fs.readFileSync(envPath, 'utf8')

    return OPENAI_ENV_LINE_RE.test(content)
  } catch {
    return false
  }
}

export function resolveCanonicalLocalProfileHome({
  hermesHome,
  profile,
  ensureExists = false
}: {
  hermesHome: string
  profile: string
  ensureExists?: boolean
}): string | null {
  const profileName = String(profile || 'default').trim() || 'default'

  if (!isValidAroProfileName(profileName)) {
    throw new AroRuntimeWorkerError(`Invalid profile name "${profileName}".`, 'ARO_INVALID_PROFILE')
  }

  const rootResolved = path.resolve(hermesHome)

  const target =
    profileName === 'default' ? rootResolved : path.resolve(path.join(rootResolved, 'profiles', profileName))

  if (profileName !== 'default') {
    const profilesRoot = path.resolve(rootResolved, 'profiles')
    const rel = path.relative(profilesRoot, target)

    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new AroRuntimeWorkerError(
        `Profile path escapes profiles directory: "${profileName}".`,
        'ARO_INVALID_PROFILE'
      )
    }
  }

  if (ensureExists) {
    fs.mkdirSync(target, { recursive: true })
  } else if (!fs.existsSync(target)) {
    return null
  }

  return fs.realpathSync.native(target)
}

export interface RunProviderKeyCoordinatorOptions {
  python: string
  cwd: string
  env: NodeJS.ProcessEnv
  profileHome: string
  mode: 'migrate' | 'retire'
  verifyPersisted?: (entries: ReadonlyMap<string, string>) => void
  trustedPids?: number[]
  timeoutMs?: number
  spawnChild?: (command: string, args: string[], options: Parameters<typeof spawn>[2]) => ChildProcess
}

export async function runProviderKeyMigrationCoordinator({
  python,
  cwd,
  env,
  profileHome,
  mode,
  verifyPersisted,
  trustedPids = [process.pid],
  timeoutMs = COORDINATOR_TIMEOUT_MS,
  spawnChild = spawn
}: RunProviderKeyCoordinatorOptions): Promise<void> {
  if (mode === 'migrate' && !verifyPersisted) {
    throw new AroRuntimeWorkerError(
      'Protected provider credential verifier is required for migration.',
      'ARO_PROVIDER_KEY_MIGRATION_FAILED'
    )
  }

  const cleanEnv: NodeJS.ProcessEnv = { ...env }

  for (const key of Object.keys(cleanEnv)) {
    const upper = key.toUpperCase()

    if (upper === OPENAI_VAULT_SLOT || upper.startsWith(`${OPENAI_VAULT_SLOT}_`)) {
      delete cleanEnv[key]
    }
  }

  const args = ['-u', '-m', 'aro_cli.provider_key_migrate_entry', '--profile-home', profileHome, '--mode', mode]

  for (const pid of trustedPids) {
    if (Number.isInteger(pid) && pid > 0) {
      args.push('--trusted-pid', String(pid))
    }
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawnChild(python, args, {
      cwd,
      env: cleanEnv,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })

    let settled = false
    let offerCount = 0
    let pending = ''
    let stderrText = ''

    const done = (error?: Error) => {
      if (settled) {
        return
      }

      settled = true
      clearTimeout(timer)

      if (error) {
        reject(error)
      } else {
        resolve()
      }
    }

    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        // Ignore termination race after timeout.
      }

      done(
        new AroRuntimeWorkerError(
          'Timed out preparing Windows provider credential protection for this profile.',
          'ARO_PROVIDER_KEY_MIGRATION_FAILED'
        )
      )
    }, timeoutMs)

    child.stdin?.on('error', () => {
      try {
        child.kill()
      } catch {
        // Ignore kill error on broken pipe.
      }
    })

    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      if (stderrText.length < 4096) {
        stderrText += chunk.slice(0, 4096 - stderrText.length)
      }
    })

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      if (mode !== 'migrate' || !verifyPersisted) {
        return
      }

      pending += chunk

      if (Buffer.byteLength(pending) > IMPORT_LINE_LIMIT) {
        try {
          child.kill()
        } catch {
          // Ignore kill error on oversized offer.
        }

        done(
          new AroRuntimeWorkerError(
            'Legacy provider credential migration payload exceeded safe bounds.',
            'ARO_PROVIDER_KEY_MIGRATION_FAILED'
          )
        )

        return
      }

      const newline = pending.indexOf('\n')

      if (newline < 0) {
        return
      }

      if (++offerCount !== 1 || newline !== pending.length - 1) {
        try {
          child.kill()
        } catch {
          // Ignore kill error on unexpected extra frame.
        }

        done(
          new AroRuntimeWorkerError(
            'Unexpected legacy provider credential migration exchange.',
            'ARO_PROVIDER_KEY_MIGRATION_FAILED'
          )
        )

        return
      }

      const line = pending.slice(0, newline)
      pending = ''
      const reply = answerProviderKeyImport(line, verifyPersisted)

      if (!reply) {
        try {
          child.kill()
        } catch {
          // Ignore kill error on malformed offer.
        }

        done(
          new AroRuntimeWorkerError(
            'Malformed legacy provider credential migration request.',
            'ARO_PROVIDER_KEY_MIGRATION_FAILED'
          )
        )

        return
      }

      child.stdin?.end(`${JSON.stringify(reply)}\n`)
    })

    child.once('error', error => {
      done(
        new AroRuntimeWorkerError(
          `Could not start Windows provider-key migration: ${error.message}`,
          'ARO_PROVIDER_KEY_MIGRATION_FAILED'
        )
      )
    })

    child.once('close', code => {
      if (settled) {
        return
      }

      if (code === 0) {
        done()

        return
      }

      const detail = stderrText.trim()

      done(
        new AroRuntimeWorkerError(
          detail || 'Windows provider-key migration could not obtain exclusive profile ownership.',
          // Exit 3: the preflight found another process holding the profile; nothing was changed.
          code === 3 ? 'ARO_PROVIDER_KEY_MIGRATION_BLOCKED' : 'ARO_PROVIDER_KEY_MIGRATION_FAILED'
        )
      )
    })
  })
}

export async function prepareWindowsWorkerProviderVault({
  userData,
  canonicalHome,
  python,
  cwd,
  env,
  storage,
  trustedPids,
  log
}: {
  userData: string
  canonicalHome: string
  python: string
  cwd: string
  env: NodeJS.ProcessEnv
  storage: Pick<typeof safeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>
  trustedPids?: number[]
  log?: (line: string) => void
}): Promise<{ readProviderKey: (slot: string) => string | null } | null> {
  if (process.platform !== 'win32') {
    return null
  }

  let encryptionReady = false

  try {
    encryptionReady = storage.isEncryptionAvailable()
  } catch {
    encryptionReady = false
  }

  if (!encryptionReady) {
    if (isLegacyOpenAISlotRetired(canonicalHome)) {
      throw new AroRuntimeWorkerError(
        'Windows secure provider credential storage is unavailable for this vault-managed profile.',
        'ARO_PROVIDER_KEY_VAULT_UNAVAILABLE'
      )
    }

    return null
  }

  const vault = openWindowsProviderKeyVault(
    fs.realpathSync.native(userData),
    canonicalHome,
    new Set([OPENAI_VAULT_SLOT]),
    storage
  )

  if (hasLegacyOpenAIDotenvAssignment(canonicalHome)) {
    try {
      await runProviderKeyMigrationCoordinator({
        python,
        cwd,
        env,
        profileHome: canonicalHome,
        mode: 'migrate',
        verifyPersisted: vault.importLegacy,
        trustedPids
      })
    } catch (error) {
      // Another OLYQA process (a TUI, a script) holds the profile, so the one-time move into
      // secure storage cannot run now. Start on the existing .env key, as before the vault
      // existed, and retry on the next worker start. A retired slot has no .env fallback.
      if (
        error instanceof AroRuntimeWorkerError &&
        error.code === 'ARO_PROVIDER_KEY_MIGRATION_BLOCKED' &&
        !isLegacyOpenAISlotRetired(canonicalHome)
      ) {
        log?.(
          `[provider-key] secure key storage postponed, using the key in .env until the next start: ${error.message}`
        )

        return null
      }

      throw error
    }
  }

  return { readProviderKey: slot => vault.read(slot) }
}
