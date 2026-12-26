/**
 * aro-account-store.ts
 *
 * OS-backed secure credential storage for OLYQA account sessions.
 * Follows the safeStorage architecture of native-token-store.ts:
 * AroAccountSession -> JSON -> safeStorage encrypted blob -> disk store file.
 *
 * Multi-account and multi-profile isolation:
 * Sessions are keyed per profile (defaulting to 'default'). A profile switch
 * strictly scopes to that profile's authenticated account, preventing cross-profile
 * token leaks.
 *
 * All I/O is injectable so it is fully testable without native Electron modules.
 */

import type { AroAccountSession } from './aro-firebase-auth'

export interface StoredAroSecret {
  encoding?: string
  value?: string
}

export interface AroAccountStoreIo {
  encrypt: (plaintext: string) => StoredAroSecret | null
  decrypt: (secret: any) => string
  readStoreText: () => string
  writeStoreText: (text: string) => void
  rememberLog?: (message: string) => void
}

export interface SanitizedAroAccount {
  uid: string
  email: string
  displayName: string
  photoUrl?: string
  profileKey: string
  expiresAt: number
}

function readStore(io: AroAccountStoreIo): Record<string, any> {
  try {
    const raw = io.readStoreText()
    const parsed = JSON.parse(raw)

    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

/**
 * Loads and decrypts the account session for a profile.
 * Returns null if no session exists or decryption fails.
 */
export function loadAroAccountSession(io: AroAccountStoreIo, profileKey = 'default'): AroAccountSession | null {
  const store = readStore(io)
  const entry = store[profileKey]

  // OLYQA account credentials must never be read from legacy plaintext envelopes.
  if (!entry || entry.encoding !== 'safeStorage' || typeof entry.value !== 'string') {
    return null
  }

  try {
    const decrypted = io.decrypt(entry)

    if (!decrypted) {
      return null
    }

    const session: AroAccountSession = JSON.parse(decrypted)

    if (!session || typeof session !== 'object' || !session.uid || !session.idToken) {
      return null
    }

    return session
  } catch (err: any) {
    io.rememberLog?.(`[aro-account-store] Failed to decrypt session for profile ${profileKey}: ${err?.message || err}`)

    return null
  }
}

/**
 * Encrypts and persists an account session for a profile.
 * Throws if encryption fails to prevent persisting unencrypted or empty credentials.
 */
export function persistAroAccountSession(
  io: AroAccountStoreIo,
  session: AroAccountSession | null,
  profileKey = 'default'
): void {
  const store = readStore(io)

  if (!session) {
    if (profileKey in store) {
      delete store[profileKey]
      io.writeStoreText(JSON.stringify(store, null, 2))
    }

    return
  }

  const plaintext = JSON.stringify(session)
  const encrypted = io.encrypt(plaintext)

  if (!encrypted || encrypted.encoding !== 'safeStorage' || typeof encrypted.value !== 'string' || !encrypted.value) {
    throw new Error('OS secure storage encryption unavailable; refusing to persist credentials in plaintext')
  }

  store[profileKey] = encrypted
  io.writeStoreText(JSON.stringify(store, null, 2))
  io.rememberLog?.(`[aro-account-store] Persisted session for ${session.email} (profile: ${profileKey})`)
}

/**
 * Returns list of stored accounts without raw tokens or secrets.
 */
export function listStoredAroAccounts(io: AroAccountStoreIo): SanitizedAroAccount[] {
  const store = readStore(io)
  const results: SanitizedAroAccount[] = []

  for (const [profileKey, secret] of Object.entries(store)) {
    if (secret?.encoding !== 'safeStorage' || typeof secret.value !== 'string') {
      continue
    }

    try {
      const decrypted = io.decrypt(secret)

      if (!decrypted) {
        continue
      }
      const session: AroAccountSession = JSON.parse(decrypted)

      if (session?.uid) {
        results.push({
          uid: session.uid,
          email: session.email || '',
          displayName: session.displayName || '',
          photoUrl: session.photoUrl,
          profileKey,
          expiresAt: session.expiresAt || 0
        })
      }
    } catch {
      // Ignore corrupted entries
    }
  }

  return results
}
