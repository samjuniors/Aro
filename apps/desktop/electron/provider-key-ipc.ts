import fs from 'node:fs'

import { BrowserWindow, type IpcMain, type IpcMainInvokeEvent, safeStorage, type WebContents } from 'electron'

import type { AroRuntimeSupervisor } from './aro-runtime-supervisor'
import {
  hasLegacyOpenAIDotenvAssignment,
  isLegacyOpenAISlotRetired,
  OPENAI_VAULT_SLOT,
  type ProviderKeyStatusResult,
  runProviderKeyMigrationCoordinator
} from './provider-key-broker'
import { enterWindowsOpenAIKey } from './provider-key-entry'
import { openWindowsProviderKeyVault } from './provider-key-vault'

export const ARO_PROVIDER_KEY_CHANNELS = {
  status: 'aro:provider-key:status',
  promptSet: 'aro:provider-key:prompt-set',
  remove: 'aro:provider-key:remove'
} as const

export interface ProviderKeyScopePayload {
  connectionId?: string | null
  profile?: string | null
}

export interface ProviderKeyPromptResult {
  status: 'saved' | 'cancelled' | 'busy' | 'unavailable' | 'blocked'
  managed: boolean
  configured: boolean
  message?: string
}

export interface ProviderKeyRemoveResult {
  removed: boolean
  managed: boolean
  configured: boolean
  message?: string
}

export interface LocalProviderTarget {
  local: boolean
  profile: string
  canonicalHome: string | null
  pythonSpec?: { command: string; cwd: string; env: NodeJS.ProcessEnv } | null
}

export interface RegisterProviderKeyIpcOptions {
  ipcMain: Pick<IpcMain, 'handle'> & Partial<Pick<IpcMain, 'removeHandler'>>
  supervisor: Pick<AroRuntimeSupervisor, 'stop'>
  getUserDataPath: () => string
  getHelperPath: () => string | null
  getTrustedPids?: () => number[]
  resolveTarget: (
    scope: ProviderKeyScopePayload,
    options?: { ensureExists?: boolean; withPython?: boolean }
  ) => Promise<LocalProviderTarget>
  getOwnerWindow?: (sender: WebContents) => BrowserWindow | null
  enterKey?: typeof enterWindowsOpenAIKey
  runCoordinator?: typeof runProviderKeyMigrationCoordinator
  openVault?: typeof openWindowsProviderKeyVault
  storage?: Pick<typeof safeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>
  platform?: NodeJS.Platform
}

function normalizeScopePayload(raw: unknown): ProviderKeyScopePayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {}
  }

  const record = raw as Record<string, unknown>

  return {
    connectionId: typeof record.connectionId === 'string' ? record.connectionId : null,
    profile: typeof record.profile === 'string' ? record.profile : null
  }
}

export function registerProviderKeyIpc({
  ipcMain,
  supervisor,
  getUserDataPath,
  getHelperPath,
  getTrustedPids = () => [process.pid],
  resolveTarget,
  getOwnerWindow = sender => BrowserWindow.fromWebContents(sender),
  enterKey = enterWindowsOpenAIKey,
  runCoordinator = runProviderKeyMigrationCoordinator,
  openVault = openWindowsProviderKeyVault,
  storage = safeStorage,
  platform = process.platform
}: RegisterProviderKeyIpcOptions): () => void {
  const isAvailable = () => {
    if (platform !== 'win32') {
      return false
    }

    try {
      return storage.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  const readVaultStatus = (canonicalHome: string | null) => {
    if (!canonicalHome) {
      return { managed: false, configured: false }
    }

    const vault = openVault(
      fs.realpathSync.native(getUserDataPath()),
      canonicalHome,
      new Set([OPENAI_VAULT_SLOT]),
      storage
    )

    const st = vault.status(OPENAI_VAULT_SLOT)

    return {
      vault,
      managed: st.managed || isLegacyOpenAISlotRetired(canonicalHome),
      configured: st.configured
    }
  }

  ipcMain.handle(
    ARO_PROVIDER_KEY_CHANNELS.status,
    async (_event, rawScope?: unknown): Promise<ProviderKeyStatusResult> => {
      if (!isAvailable()) {
        return { supported: false, managed: false, configured: false }
      }

      try {
        const target = await resolveTarget(normalizeScopePayload(rawScope), { ensureExists: false })

        if (!target.local) {
          return { supported: false, managed: false, configured: false }
        }

        if (!target.canonicalHome) {
          return { supported: true, managed: false, configured: false }
        }

        const info = readVaultStatus(target.canonicalHome)

        return { supported: true, managed: info.managed, configured: info.configured }
      } catch {
        return { supported: false, managed: false, configured: false }
      }
    }
  )

  ipcMain.handle(
    ARO_PROVIDER_KEY_CHANNELS.promptSet,
    async (event: IpcMainInvokeEvent, rawScope?: unknown): Promise<ProviderKeyPromptResult> => {
      if (!isAvailable()) {
        return { status: 'unavailable', managed: false, configured: false }
      }

      const helperPath = getHelperPath()
      const owner = getOwnerWindow(event.sender)

      if (!helperPath || !owner || owner.isDestroyed()) {
        return { status: 'unavailable', managed: false, configured: false }
      }

      const target = await resolveTarget(normalizeScopePayload(rawScope), { ensureExists: true, withPython: true })

      if (!target.local || !target.canonicalHome) {
        return { status: 'unavailable', managed: false, configured: false }
      }

      const canonicalHome = target.canonicalHome
      const info = readVaultStatus(canonicalHome)

      if (!info.vault) {
        return { status: 'unavailable', managed: false, configured: false }
      }

      const hadLegacy = hasLegacyOpenAIDotenvAssignment(canonicalHome)

      if (hadLegacy) {
        if (!target.pythonSpec) {
          return {
            status: 'blocked',
            managed: info.managed,
            configured: info.configured,
            message: 'Python runtime unavailable to retire the existing OpenAI entry in .env.'
          }
        }

        await supervisor.stop(target.profile)

        try {
          await runCoordinator({
            python: target.pythonSpec.command,
            cwd: target.pythonSpec.cwd,
            env: target.pythonSpec.env,
            profileHome: canonicalHome,
            mode: 'migrate',
            verifyPersisted: info.vault.importLegacy,
            trustedPids: getTrustedPids()
          })
        } catch (err) {
          const latest = readVaultStatus(canonicalHome)

          return {
            status: 'blocked',
            managed: latest.managed,
            configured: latest.configured,
            message: err instanceof Error ? err.message : 'Exclusive profile transition was blocked.'
          }
        }
      }

      const entryStatus = await enterKey({
        owner,
        canonicalProfileHome: canonicalHome,
        helperPath
      })

      if (
        entryStatus === 'saved' &&
        (!isLegacyOpenAISlotRetired(canonicalHome) || hasLegacyOpenAIDotenvAssignment(canonicalHome))
      ) {
        if (!target.pythonSpec) {
          const latest = readVaultStatus(canonicalHome)

          return {
            status: 'blocked',
            managed: latest.managed,
            configured: latest.configured,
            message: 'Python runtime unavailable to lock the legacy OpenAI slot.'
          }
        }

        await supervisor.stop(target.profile)

        try {
          await runCoordinator({
            python: target.pythonSpec.command,
            cwd: target.pythonSpec.cwd,
            env: target.pythonSpec.env,
            profileHome: canonicalHome,
            mode: 'retire',
            trustedPids: getTrustedPids()
          })
        } catch (err) {
          const latest = readVaultStatus(canonicalHome)

          return {
            status: 'blocked',
            managed: latest.managed,
            configured: latest.configured,
            message: err instanceof Error ? err.message : 'Could not finalize managed OpenAI marker.'
          }
        }
      }

      const after = readVaultStatus(canonicalHome)

      return { status: entryStatus, managed: after.managed, configured: after.configured }
    }
  )

  ipcMain.handle(
    ARO_PROVIDER_KEY_CHANNELS.remove,
    async (_event, rawScope?: unknown): Promise<ProviderKeyRemoveResult> => {
      if (!isAvailable()) {
        return { removed: false, managed: false, configured: false }
      }

      const target = await resolveTarget(normalizeScopePayload(rawScope), { ensureExists: false, withPython: true })

      if (!target.local || !target.canonicalHome) {
        return { removed: false, managed: false, configured: false }
      }

      const canonicalHome = target.canonicalHome
      const info = readVaultStatus(canonicalHome)

      if (!info.vault) {
        return { removed: false, managed: false, configured: false }
      }

      const hadLegacy = hasLegacyOpenAIDotenvAssignment(canonicalHome)
      const needsRetire = hadLegacy || !isLegacyOpenAISlotRetired(canonicalHome)

      if (needsRetire) {
        if (!target.pythonSpec) {
          return {
            removed: false,
            managed: info.managed,
            configured: info.configured,
            message: 'Python runtime unavailable to retire the OpenAI entry in .env.'
          }
        }

        await supervisor.stop(target.profile)

        try {
          await runCoordinator({
            python: target.pythonSpec.command,
            cwd: target.pythonSpec.cwd,
            env: target.pythonSpec.env,
            profileHome: canonicalHome,
            mode: 'retire',
            trustedPids: getTrustedPids()
          })
        } catch (err) {
          const latest = readVaultStatus(canonicalHome)

          return {
            removed: false,
            managed: latest.managed,
            configured: latest.configured,
            message: err instanceof Error ? err.message : 'Exclusive profile transition was blocked.'
          }
        }
      }

      const removed = info.vault.remove(OPENAI_VAULT_SLOT)
      const after = readVaultStatus(canonicalHome)

      return { removed: removed || hadLegacy, managed: after.managed, configured: after.configured }
    }
  )

  return () => {
    for (const channel of Object.values(ARO_PROVIDER_KEY_CHANNELS)) {
      ipcMain.removeHandler?.(channel)
    }
  }
}
