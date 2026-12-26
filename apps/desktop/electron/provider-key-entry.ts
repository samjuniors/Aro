import { spawn } from 'node:child_process'
import { realpathSync, statSync } from 'node:fs'
import path from 'node:path'

import { app, type BrowserWindow, safeStorage } from 'electron'

import { openWindowsProviderKeyVault } from './provider-key-vault'

const SLOT = 'OPENAI_API_KEY'
const KEY_LIMIT = 8192
const PROMPT_TIMEOUT_MS = 120_000
let promptActive = false

type KeyEntryStatus = 'saved' | 'cancelled' | 'busy' | 'unavailable'

interface WindowsKeyEntryOptions {
  owner: BrowserWindow
  canonicalProfileHome: string
  helperPath: string
}

/**
 * Trusted main only. The caller supplies the current local profile's canonical
 * home and the installed helper path. No caller supplies a slot or a key.
 * Do not expose this function or its options through generic IPC.
 */
export async function enterWindowsOpenAIKey({
  owner,
  canonicalProfileHome,
  helperPath
}: WindowsKeyEntryOptions): Promise<KeyEntryStatus> {
  if (
    process.platform !== 'win32' ||
    process.type !== 'browser' ||
    !app.isReady() ||
    !path.isAbsolute(helperPath) ||
    !path.isAbsolute(canonicalProfileHome) ||
    owner.isDestroyed() ||
    !owner.isVisible()
  ) {
    return 'unavailable'
  }

  if (promptActive) {
    return 'busy'
  }

  const home = path.normalize(canonicalProfileHome)
  const label = path
    .basename(home)
    .slice(0, 100)
    .replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, '\uFFFD')

  try {
    const original = statSync(home, { bigint: true })

    if (!label || !original.isDirectory() || realpathSync.native(home) !== home) {
      return 'unavailable'
    }

    // Check DPAPI and the existing record before asking anyone to enter a secret.
    const vault = openWindowsProviderKeyVault(app.getPath('userData'), home, new Set([SLOT]), safeStorage)
    const mode = vault.read(SLOT) === null ? 'add' : 'replace'
    const handle = owner.getNativeWindowHandle()
    const hwnd = handle.length === 8 ? handle.readBigUInt64LE() : BigInt(handle.readUInt32LE())

    promptActive = true

    return await new Promise<KeyEntryStatus>(resolve => {
      // Built as a Windows GUI executable, so no console needs hiding.
      const child = spawn(helperPath, [hwnd.toString(16), label, mode], {
        cwd: path.dirname(helperPath),
        env: { SystemRoot: process.env.SystemRoot },
        shell: false,
        stdio: ['pipe', 'pipe', 'ignore']
      })

      const data = Buffer.alloc(KEY_LIMIT)
      let length = 0
      let stopped: KeyEntryStatus | undefined
      let done = false
      const timeout = setTimeout(() => stop('unavailable'), PROMPT_TIMEOUT_MS)
      const onOwnerClosed = () => stop('cancelled')

      const finish = (status: KeyEntryStatus) => {
        done = true
        clearTimeout(timeout)
        owner.removeListener('closed', onOwnerClosed)
        child.stdin.destroy()
        data.fill(0)
        resolve(status)
      }

      const stop = (status: KeyEntryStatus) => {
        if (done || stopped) {
          return
        }

        stopped = status
        data.fill(0)
        child.stdin.destroy()
        child.kill()
      }

      const onFailure = () => stop('unavailable')

      owner.once('closed', onOwnerClosed)
      child.on('error', onFailure)
      child.stdin.on('error', onFailure)
      child.stdout.on('error', onFailure)
      child.stdout.on('data', (chunk: Buffer) => {
        try {
          if (stopped) {
            return
          }

          if (chunk.length > data.length - length || chunk.some(byte => byte < 33 || byte > 126)) {
            stop('unavailable')

            return
          }

          length += chunk.copy(data, length)
        } finally {
          chunk.fill(0)
        }
      })
      child.once('close', code => {
        if (stopped) {
          finish(stopped)

          return
        }

        if (code === 1 && length === 0) {
          finish('cancelled')

          return
        }

        if (code !== 0 || length === 0 || owner.isDestroyed()) {
          finish('unavailable')

          return
        }

        try {
          const current = statSync(home, { bigint: true })

          if (current.dev !== original.dev || current.ino !== original.ino || realpathSync.native(home) !== home) {
            finish('unavailable')

            return
          }

          vault.write(SLOT, data.toString('ascii', 0, length))
          finish('saved')
        } catch {
          finish('unavailable')
        }
      })
    })
  } catch {
    // Neither a process error nor a filesystem/DPAPI error crosses this API.
    return 'unavailable'
  } finally {
    promptActive = false
  }
}
