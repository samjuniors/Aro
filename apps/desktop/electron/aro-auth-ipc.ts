/**
 * aro-auth-ipc.ts
 *
 * Electron IPC registration for Aro Authentication and Cloud Gateway (`aro:auth:*` & `aro:gateway:*`).
 * Bridges Firebase Google authentication via external browser loopback flow, encrypted
 * OS-backed credential storage, automatic session refresh, multi-account isolation,
 * and Cloudflare Worker BYOK AI routing.
 */

import type { IpcMain } from 'electron'

import {
  type AroAccountSession,
  buildRefreshRequest,
  type FirebaseClientConfig,
  getDefaultFirebaseConfig,
  isSessionExpired,
  parseRefreshResponse,
  redactAuthSecrets
} from './aro-firebase-auth'
import { runAroFirebaseLogin } from './aro-firebase-login'
import {
  type AroAccountStoreIo,
  listStoredAroAccounts,
  loadAroAccountSession,
  persistAroAccountSession,
  type SanitizedAroAccount
} from './aro-account-store'
import {
  assertTrustedAroGatewayOrigin,
  callGatewayAi,
  checkGatewayReady,
  getGatewayMe,
  getGatewayUsage
} from './aro-gateway-client'

export const ARO_AUTH_CHANNELS = {
  login: 'aro:auth:login',
  getSession: 'aro:auth:get-session',
  logout: 'aro:auth:logout',
  listAccounts: 'aro:auth:list-accounts',
  gatewayReady: 'aro:gateway:ready',
  gatewayMe: 'aro:gateway:me',
  gatewayUsage: 'aro:gateway:usage',
  gatewayCallAi: 'aro:gateway:call-ai'
} as const

export interface RegisterAroAuthIpcOptions {
  ipcMain: Pick<IpcMain, 'handle'> & Partial<Pick<IpcMain, 'removeHandler'>>
  openExternal: (url: string) => Promise<void>
  storeIo: AroAccountStoreIo
  defaultConfig?: FirebaseClientConfig
  trustedGatewayUrl?: string
  rememberLog?: (msg: string) => void
  fetcher?: typeof fetch
}

export function registerAroAuthIpc({
  ipcMain,
  openExternal,
  storeIo,
  defaultConfig = getDefaultFirebaseConfig(),
  trustedGatewayUrl,
  rememberLog = () => undefined,
  fetcher = fetch
}: RegisterAroAuthIpcOptions): () => void {
  const sanitizeSession = (session: AroAccountSession, profileKey: string): SanitizedAroAccount => ({
    uid: session.uid,
    email: session.email,
    displayName: session.displayName,
    photoUrl: session.photoUrl,
    profileKey,
    expiresAt: session.expiresAt
  })

  async function ensureFreshSession(profileKey = 'default', apiKey?: string): Promise<AroAccountSession | null> {
    const session = loadAroAccountSession(storeIo, profileKey)
    if (!session) return null

    if (isSessionExpired(session)) {
      const keyToUse = apiKey || defaultConfig.apiKey
      if (!keyToUse) {
        rememberLog(`[aro-auth] Session for profile ${profileKey} expired and no API key available to refresh`)
        return session
      }

      try {
        const refreshReq = buildRefreshRequest(session.refreshToken, keyToUse)
        const res = await fetcher(refreshReq.url, {
          method: refreshReq.method,
          headers: refreshReq.headers,
          body: refreshReq.body,
          signal: AbortSignal.timeout(10000)
        })

        if (!res.ok) {
          const errText = await res.text()
          throw new Error(`Refresh failed with HTTP ${res.status}: ${errText}`)
        }

        const data = await res.json()
        const refreshed = parseRefreshResponse(data, session)
        persistAroAccountSession(storeIo, refreshed, profileKey)
        rememberLog(`[aro-auth] Refreshed session for profile ${profileKey}`)
        return refreshed
      } catch (err: any) {
        rememberLog(`[aro-auth] Session refresh failed: ${redactAuthSecrets(err?.message || String(err))}`)
        return session
      }
    }

    return session
  }

  // 1. aro:auth:login
  ipcMain.handle(ARO_AUTH_CHANNELS.login, async (_event, customConfig?: Partial<FirebaseClientConfig>, profileKey = 'default') => {
    try {
      // Project identity is pinned by the main process. The renderer may
      // supply only public Google/Firebase client identifiers, never a
      // different issuer/project or an OAuth client secret.
      if (Object.keys(customConfig || {}).some(key => key !== 'apiKey' && key !== 'googleClientId')) {
        throw new Error('Unsupported Firebase login configuration override')
      }
      const config: FirebaseClientConfig = {
        ...defaultConfig,
        ...(customConfig?.apiKey ? { apiKey: customConfig.apiKey } : {}),
        ...(customConfig?.googleClientId ? { googleClientId: customConfig.googleClientId } : {})
      }
      if (!config.apiKey || !config.googleClientId) {
        throw new Error('Firebase API key and Google Desktop OAuth Client ID are required')
      }

      const session = await runAroFirebaseLogin(config, {
        openExternal,
        rememberLog
      })

      persistAroAccountSession(storeIo, session, profileKey)
      return { ok: true, account: sanitizeSession(session, profileKey) }
    } catch (err: any) {
      const msg = redactAuthSecrets(err?.message || String(err))
      rememberLog(`[aro-auth] Login failed: ${msg}`)
      return { ok: false, error: msg }
    }
  })

  // 2. aro:auth:get-session
  ipcMain.handle(ARO_AUTH_CHANNELS.getSession, async (_event, profileKey = 'default') => {
    try {
      const session = await ensureFreshSession(profileKey)
      if (!session) return { ok: true, account: null }
      return { ok: true, account: sanitizeSession(session, profileKey) }
    } catch (err: any) {
      return { ok: false, error: redactAuthSecrets(err?.message || String(err)) }
    }
  })

  // 3. aro:auth:logout
  ipcMain.handle(ARO_AUTH_CHANNELS.logout, async (_event, profileKey = 'default') => {
    try {
      persistAroAccountSession(storeIo, null, profileKey)
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: redactAuthSecrets(err?.message || String(err)) }
    }
  })

  // 4. aro:auth:list-accounts
  ipcMain.handle(ARO_AUTH_CHANNELS.listAccounts, async () => {
    try {
      const accounts = listStoredAroAccounts(storeIo)
      return { ok: true, accounts }
    } catch (err: any) {
      return { ok: false, error: redactAuthSecrets(err?.message || String(err)) }
    }
  })

  // 5. aro:gateway:ready
  ipcMain.handle(ARO_AUTH_CHANNELS.gatewayReady, async (_event, gatewayUrl: string) => {
    try {
      return await checkGatewayReady(assertTrustedAroGatewayOrigin(gatewayUrl, trustedGatewayUrl), fetcher)
    } catch {
      return { ok: false, status: 'untrusted_gateway_origin', ai: false }
    }
  })

  // 6. aro:gateway:me
  ipcMain.handle(ARO_AUTH_CHANNELS.gatewayMe, async (_event, gatewayUrl: string, profileKey = 'default') => {
    try {
      const session = await ensureFreshSession(profileKey)
      if (!session) throw new Error('Not logged in')
      const me = await getGatewayMe(assertTrustedAroGatewayOrigin(gatewayUrl, trustedGatewayUrl), session.idToken, fetcher)
      return { ok: true, me }
    } catch (err: any) {
      return { ok: false, error: redactAuthSecrets(err?.message || String(err)) }
    }
  })

  // 7. aro:gateway:usage
  ipcMain.handle(ARO_AUTH_CHANNELS.gatewayUsage, async (_event, gatewayUrl: string, profileKey = 'default') => {
    try {
      const session = await ensureFreshSession(profileKey)
      if (!session) throw new Error('Not logged in')
      const usage = await getGatewayUsage(assertTrustedAroGatewayOrigin(gatewayUrl, trustedGatewayUrl), session.idToken, fetcher)
      return { ok: true, usage }
    } catch (err: any) {
      return { ok: false, error: redactAuthSecrets(err?.message || String(err)) }
    }
  })

  // 8. aro:gateway:call-ai
  ipcMain.handle(ARO_AUTH_CHANNELS.gatewayCallAi, async (_event, payload: {
    gatewayUrl: string
    route: string
    providerKey: string
    body: Record<string, any>
    profileKey?: string
  }) => {
    try {
      const session = await ensureFreshSession(payload.profileKey || 'default')
      if (!session) throw new Error('Not logged in to Aro Gateway')

      const response = await callGatewayAi(
        assertTrustedAroGatewayOrigin(payload.gatewayUrl, trustedGatewayUrl),
        session.idToken,
        payload.providerKey,
        payload.route,
        payload.body,
        fetcher
      )

      const contentType = response.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        const json = await response.json()
        return { ok: true, data: json }
      }
      const text = await response.text()
      return { ok: true, text }
    } catch (err: any) {
      return { ok: false, error: redactAuthSecrets(err?.message || String(err)) }
    }
  })

  // Return unregister callback
  return () => {
    if (ipcMain.removeHandler) {
      Object.values(ARO_AUTH_CHANNELS).forEach(channel => {
        ipcMain.removeHandler?.(channel)
      })
    }
  }
}
