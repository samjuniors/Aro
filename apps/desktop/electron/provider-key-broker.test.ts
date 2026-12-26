import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  hasLegacyOpenAIDotenvAssignment,
  isLegacyOpenAISlotRetired,
  OPENAI_VAULT_SLOT,
  resolveCanonicalLocalProfileHome,
  resolveProviderKeyHelperPath,
  runProviderKeyMigrationCoordinator
} from './provider-key-broker'
import { ARO_PROVIDER_KEY_CHANNELS, registerProviderKeyIpc } from './provider-key-ipc'

function createFakeSafeStorage() {
  const prefix = 'dpapi-test:'

  return {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from(prefix + text, 'utf8'),
    decryptString: (buf: Buffer) => {
      const decoded = buf.toString('utf8')

      if (!decoded.startsWith(prefix)) {
        throw new Error('corrupt ciphertext')
      }

      return decoded.slice(prefix.length)
    }
  }
}

function createFakeIpcMain() {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()

  return {
    handle(channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) {
      handlers.set(channel, handler)
    },
    removeHandler(channel: string) {
      handlers.delete(channel)
    },
    invoke(channel: string, event: unknown, ...args: unknown[]) {
      const fn = handlers.get(channel)

      if (!fn) {
        throw new Error(`Missing handler for ${channel}`)
      }

      return fn(event, ...args)
    }
  }
}

describe('provider-key-broker & status-only IPC', () => {
  const tempRoots: string[] = []

  afterEach(() => {
    for (const root of tempRoots.splice(0)) {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  function makeRoot(prefix = 'aro-gateb-'): string {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))

    tempRoots.push(dir)

    return dir
  }

  it('resolves helper paths, dotenv legacy lines, and local canonical homes safely', () => {
    const root = makeRoot()
    const appRoot = path.join(root, 'app')
    const resDir = path.join(root, 'resources')

    fs.mkdirSync(path.join(appRoot, 'build'), { recursive: true })
    fs.mkdirSync(resDir, { recursive: true })
    fs.writeFileSync(path.join(appRoot, 'build', 'provider-key-prompt.exe'), 'exe')
    fs.writeFileSync(path.join(resDir, 'provider-key-prompt.exe'), 'exe')

    expect(resolveProviderKeyHelperPath({ appRoot, resourcesPath: resDir, isPackaged: false })).toBe(
      fs.realpathSync.native(path.join(appRoot, 'build', 'provider-key-prompt.exe'))
    )
    expect(resolveProviderKeyHelperPath({ appRoot, resourcesPath: resDir, isPackaged: true })).toBe(
      fs.realpathSync.native(path.join(resDir, 'provider-key-prompt.exe'))
    )

    const hermesHome = path.join(root, '.hermes')

    fs.mkdirSync(path.join(hermesHome, 'profiles', 'coder'), { recursive: true })
    expect(resolveCanonicalLocalProfileHome({ hermesHome, profile: 'coder' })).toBe(
      fs.realpathSync.native(path.join(hermesHome, 'profiles', 'coder'))
    )
    expect(() => resolveCanonicalLocalProfileHome({ hermesHome, profile: '../escape' })).toThrow(/Invalid profile/)

    fs.writeFileSync(path.join(hermesHome, '.env'), '# comment\nOPENAI_API_KEY=sk-legacy\n')
    expect(hasLegacyOpenAIDotenvAssignment(hermesHome)).toBe(true)
    expect(isLegacyOpenAISlotRetired(hermesHome)).toBe(false)
    fs.writeFileSync(path.join(hermesHome, '.aro-openai-key-managed'), 'v1\n')
    expect(isLegacyOpenAISlotRetired(hermesHome)).toBe(true)
  })

  it('strips ambient OPENAI_API_KEY from migration coordinator env and fails closed on non-zero exit', async () => {
    const fakeChild = Object.assign(new EventEmitter(), {
      stdin: Object.assign(new EventEmitter(), { end: vi.fn() }),
      stdout: Object.assign(new EventEmitter(), { setEncoding: vi.fn() }),
      stderr: Object.assign(new EventEmitter(), { setEncoding: vi.fn() }),
      kill: vi.fn()
    })

    let capturedEnv: NodeJS.ProcessEnv | undefined

    const promise = runProviderKeyMigrationCoordinator({
      python: 'python',
      cwd: '.',
      env: { PATH: 'x', OPENAI_API_KEY: 'sk-should-strip', OPENAI_API_KEY_ALT: 'sk-strip-2' },
      profileHome: 'C:\\temp\\prof',
      mode: 'migrate',
      verifyPersisted: vi.fn(),
      spawnChild: (_cmd, _args, opts) => {
        capturedEnv = opts?.env

        return fakeChild as never
      }
    })

    fakeChild.stderr.emit('data', 'legacy_unleased_worker: blocked')
    fakeChild.emit('close', 2)

    await expect(promise).rejects.toThrow(/legacy_unleased_worker/)
    expect(capturedEnv?.OPENAI_API_KEY).toBeUndefined()
    expect(capturedEnv?.OPENAI_API_KEY_ALT).toBeUndefined()
  })

  it('reports a preflight block (exit 3) apart from other migration failures', async () => {
    const run = async (code: number) => {
      const child = Object.assign(new EventEmitter(), {
        stdin: Object.assign(new EventEmitter(), { end: vi.fn() }),
        stdout: Object.assign(new EventEmitter(), { setEncoding: vi.fn() }),
        stderr: Object.assign(new EventEmitter(), { setEncoding: vi.fn() }),
        kill: vi.fn()
      })

      const promise = runProviderKeyMigrationCoordinator({
        python: 'python',
        cwd: '.',
        env: {},
        profileHome: 'C:\\temp\\prof',
        mode: 'migrate',
        verifyPersisted: vi.fn(),
        spawnChild: () => child as never
      })

      child.stderr.emit('data', 'desktop_or_bridge_holder: Desktop/Node process PID 7 must stop before transition.')
      child.emit('close', code)

      return promise.catch((error: { code?: string }) => error.code)
    }

    expect(await run(3)).toBe('ARO_PROVIDER_KEY_MIGRATION_BLOCKED')
    expect(await run(2)).toBe('ARO_PROVIDER_KEY_MIGRATION_FAILED')
  })

  it('registers status-only IPC for local Windows profiles and isolates remote connections', async () => {
    if (process.platform !== 'win32') {
      return
    }

    const root = makeRoot()
    const userData = path.join(root, 'userData')
    const home = path.join(root, 'profile')

    fs.mkdirSync(userData)
    fs.mkdirSync(home)

    const ipcMain = createFakeIpcMain()
    const stopMock = vi.fn().mockResolvedValue(undefined)
    const storage = createFakeSafeStorage()
    const secret = 'sk-test-never-cross-ipc-12345'
    const vaultMap = new Map<string, { managed: boolean; key: string | null }>()

    const testOpenVault = (_userData: string, canonicalHome: string) => {
      const slotState = () => vaultMap.get(canonicalHome) ?? { managed: false, key: null }

      return {
        read: (slot: string) => (slot === OPENAI_VAULT_SLOT ? slotState().key : null),
        write: (slot: string, value: string) => {
          if (slot === OPENAI_VAULT_SLOT) {
            vaultMap.set(canonicalHome, { managed: true, key: value })
          }
        },
        remove: (slot: string) => {
          const cur = slotState()

          if (slot !== OPENAI_VAULT_SLOT || cur.key === null) {
            return false
          }

          vaultMap.set(canonicalHome, { managed: true, key: null })

          return true
        },
        status: () => {
          const cur = slotState()

          return {
            managed: cur.managed || fs.existsSync(path.join(canonicalHome, '.aro-openai-key-managed')),
            configured: cur.key !== null
          }
        },
        removeProfile: () => 0,
        importLegacy: vi.fn()
      }
    }

    const enterKey = vi.fn().mockImplementation(async ({ canonicalProfileHome }: { canonicalProfileHome: string }) => {
      testOpenVault(userData, canonicalProfileHome).write(OPENAI_VAULT_SLOT, secret)

      return 'saved' as const
    })

    const runCoordinator = vi
      .fn()
      .mockImplementation(async ({ profileHome, mode }: { profileHome: string; mode: string }) => {
        if (mode === 'retire') {
          fs.writeFileSync(path.join(profileHome, '.aro-openai-key-managed'), 'aro-openai-key-managed-v1\n')
        }
      })

    const cleanup = registerProviderKeyIpc({
      ipcMain: ipcMain as never,
      supervisor: { stop: stopMock },
      getUserDataPath: () => userData,
      getHelperPath: () => path.join(root, 'helper.exe'),
      resolveTarget: async scope => ({
        local: scope.connectionId !== 'ssh-remote',
        profile: scope.profile || 'default',
        canonicalHome: scope.connectionId === 'ssh-remote' ? null : home,
        pythonSpec: { command: 'python', cwd: root, env: {} }
      }),
      getOwnerWindow: () => ({ isDestroyed: () => false }) as never,
      enterKey,
      runCoordinator,
      openVault: testOpenVault as never,
      storage,
      platform: 'win32'
    })

    try {
      expect(await ipcMain.invoke(ARO_PROVIDER_KEY_CHANNELS.status, {}, { connectionId: 'ssh-remote' })).toEqual({
        supported: false,
        managed: false,
        configured: false
      })

      expect(await ipcMain.invoke(ARO_PROVIDER_KEY_CHANNELS.status, {}, { connectionId: 'local' })).toEqual({
        supported: true,
        managed: false,
        configured: false
      })

      const saved = await ipcMain.invoke(ARO_PROVIDER_KEY_CHANNELS.promptSet, { sender: {} }, { connectionId: 'local' })

      expect(saved).toEqual({
        status: 'saved',
        managed: true,
        configured: true
      })
      expect(JSON.stringify(saved)).not.toContain(secret)
      expect(stopMock).toHaveBeenCalledWith('default')
      expect(runCoordinator).toHaveBeenCalledWith(expect.objectContaining({ mode: 'retire', profileHome: home }))
      expect(fs.existsSync(path.join(home, '.aro-openai-key-managed'))).toBe(true)

      const removed = await ipcMain.invoke(ARO_PROVIDER_KEY_CHANNELS.remove, {}, { connectionId: 'local' })

      expect(removed).toEqual({
        removed: true,
        managed: true,
        configured: false
      })
      expect(await ipcMain.invoke(ARO_PROVIDER_KEY_CHANNELS.status, {}, { connectionId: 'local' })).toEqual({
        supported: true,
        managed: true,
        configured: false
      })
    } finally {
      cleanup()
    }
  })
})
