/**
 * Tests for electron/aro-account-store.ts
 */

import { describe, expect, it } from 'vitest'

import {
  type AroAccountStoreIo,
  listStoredAroAccounts,
  loadAroAccountSession,
  persistAroAccountSession
} from './aro-account-store'
import type { AroAccountSession } from './aro-firebase-auth'

function createFakeIo(initialDisk: Record<string, any> = {}): { io: AroAccountStoreIo; getDisk: () => any } {
  let storeText = JSON.stringify(initialDisk)

  const io: AroAccountStoreIo = {
    encrypt: (plaintext: string) => ({
      encoding: 'safeStorage',
      value: Buffer.from(plaintext, 'utf8').toString('base64')
    }),
    decrypt: (secret: any) => {
      if (!secret || secret.encoding !== 'safeStorage') {
        return ''
      }

      return Buffer.from(secret.value, 'base64').toString('utf8')
    },
    readStoreText: () => storeText,
    writeStoreText: (text: string) => {
      storeText = text
    }
  }

  return { io, getDisk: () => JSON.parse(storeText) }
}

describe('aro-account-store', () => {
  const sampleSession: AroAccountSession = {
    uid: 'uid_1',
    email: 'user1@aro.dev',
    displayName: 'OLYQA Dev 1',
    idToken: 'eyJhbGci.test.sig',
    refreshToken: 'rf_test_1',
    expiresAt: Date.now() + 3600 * 1000,
    projectId: 'aro1-e35ac'
  }

  it('persists and loads session with encryption round-trip', () => {
    const { io, getDisk } = createFakeIo()

    persistAroAccountSession(io, sampleSession, 'default')

    const disk = getDisk()
    expect(disk.default).toBeDefined()
    expect(disk.default.encoding).toBe('safeStorage')
    expect(disk.default.value).not.toContain('user1@aro.dev') // must be ciphertext

    const loaded = loadAroAccountSession(io, 'default')
    expect(loaded).toEqual(sampleSession)
  })

  it('maintains profile isolation between different profiles', () => {
    const { io } = createFakeIo()

    const sessionA = { ...sampleSession, uid: 'uid_a', email: 'a@aro.dev' }
    const sessionB = { ...sampleSession, uid: 'uid_b', email: 'b@aro.dev' }

    persistAroAccountSession(io, sessionA, 'profile_work')
    persistAroAccountSession(io, sessionB, 'profile_personal')

    expect(loadAroAccountSession(io, 'profile_work')?.email).toBe('a@aro.dev')
    expect(loadAroAccountSession(io, 'profile_personal')?.email).toBe('b@aro.dev')
    expect(loadAroAccountSession(io, 'default')).toBeNull()

    const accounts = listStoredAroAccounts(io)
    expect(accounts).toHaveLength(2)
    expect(accounts.map(a => a.email)).toEqual(['a@aro.dev', 'b@aro.dev'])
  })

  it('removes session when passed null', () => {
    const { io, getDisk } = createFakeIo()

    persistAroAccountSession(io, sampleSession, 'default')
    expect(loadAroAccountSession(io, 'default')).not.toBeNull()

    persistAroAccountSession(io, null, 'default')
    expect(loadAroAccountSession(io, 'default')).toBeNull()
    expect(getDisk().default).toBeUndefined()
  })

  it('fails loudly if encryption returns null', () => {
    const { io } = createFakeIo()
    io.encrypt = () => null // simulate safeStorage unavailable

    expect(() => {
      persistAroAccountSession(io, sampleSession, 'default')
    }).toThrow(/encryption unavailable/i)
  })

  it('never persists or reads plaintext account tokens even when legacy encryption is opted out', () => {
    const { io, getDisk } = createFakeIo()
    io.encrypt = text => ({ encoding: 'plain', value: text })
    expect(() => persistAroAccountSession(io, sampleSession, 'default')).toThrow(/encryption unavailable/i)
    expect(getDisk()).toEqual({})

    const { io: legacyIo } = createFakeIo({
      default: { encoding: 'plain', value: JSON.stringify(sampleSession) }
    })

    legacyIo.decrypt = entry => entry.value // emulate legacy desktop plaintext fallback
    expect(loadAroAccountSession(legacyIo, 'default')).toBeNull()
    expect(listStoredAroAccounts(legacyIo)).toEqual([])
  })
})
