/**
 * aro-firebase-auth.ts
 *
 * Pure, electron-free helpers for OLYQA Desktop's Firebase OIDC authentication flow:
 * system-browser Google Sign-In via loopback callback, token validation, session
 * structure, and Secure Token refresh.
 *
 * Kept standalone (no `import 'electron'`) so all logic is unit-testable via
 * vitest/Node without booting Electron — following the exact architecture of
 * native-oauth.ts and native-token-store.ts.
 */

import crypto from 'node:crypto'

import aroCloudFile from '../aro-cloud.config.json'

export interface FirebaseClientConfig {
  apiKey?: string
  authDomain: string
  projectId: string
  storageBucket?: string
  messagingSenderId?: string
  appId?: string
  googleClientId?: string
  googleClientSecret?: string
}

export interface PkcePair {
  verifier: string
  challenge: string
  method: 'S256'
}

export interface AroAccountSession {
  uid: string
  email: string
  displayName: string
  photoUrl?: string
  idToken: string
  refreshToken: string
  expiresAt: number // epoch ms
  projectId: string
}

export interface StoredAroSecret {
  encoding: 'safeStorage' | 'plain'
  value: string
}

/** Default Firebase Web config for OLYQA (public client identifiers, not secrets). */
export function getDefaultFirebaseConfig(): FirebaseClientConfig {
  return { projectId: aroCloudFile.projectId, authDomain: aroCloudFile.authDomain }
}

/** Redact JWT and API keys from error messages, URLs and logs. */
export function redactAuthSecrets(input: string): string {
  if (typeof input !== 'string') {
    return ''
  }

  return input
    .replace(/(Bearer\s+)[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/gi, '$1[REDACTED_JWT]')
    .replace(/(key=)[A-Za-z0-9_-]+/gi, '$1[REDACTED_KEY]')
    .replace(/(id_token=)[A-Za-z0-9_.-]+/gi, '$1[REDACTED_ID_TOKEN]')
    .replace(/(refresh_token=)[A-Za-z0-9_.-]+/gi, '$1[REDACTED_REFRESH_TOKEN]')
    .replace(/(X-Aro-Provider-Key:\s*)[^\s\r\n]+/gi, '$1[REDACTED_PROVIDER_KEY]')
}

/** Check if session has expired or is about to expire within threshold seconds (default 300s = 5m). */
export function isSessionExpired(session: AroAccountSession, thresholdSeconds = 300): boolean {
  if (!session || typeof session.expiresAt !== 'number') {
    return true
  }

  return Date.now() >= session.expiresAt - thresholdSeconds * 1000
}

/** Base64url decoder without external dependencies. */
export function b64urlDecode(value: string): string {
  if (typeof value !== 'string') {
    throw new Error('Invalid base64url input')
  }
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)

  return Buffer.from(padded, 'base64').toString('utf8')
}

/** Decodes JWT payload without verifying signature (signature is strictly verified by Cloudflare Worker). */
export function decodeJwtPayload(token: string): Record<string, any> {
  if (typeof token !== 'string') {
    throw new Error('Invalid token')
  }
  const parts = token.split('.')

  if (parts.length !== 3) {
    throw new Error('Malformed JWT structure')
  }

  try {
    return JSON.parse(b64urlDecode(parts[1]))
  } catch {
    throw new Error('Failed to parse JWT payload')
  }
}

/**
 * Constructs the secure token refresh request options for Google Secure Token API.
 * Refreshing an ID token requires only the public API key and the refresh token.
 */
export function buildRefreshRequest(
  refreshToken: string,
  apiKey: string
): { url: string; method: string; headers: Record<string, string>; body: string } {
  if (!refreshToken) {
    throw new Error('Missing refresh token')
  }

  if (!apiKey) {
    throw new Error('Firebase API key is required to refresh session')
  }

  return {
    url: `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`
  }
}

/**
 * Parses the response from Google Secure Token API and returns updated AroAccountSession.
 */
export function parseRefreshResponse(responseBody: any, currentSession: AroAccountSession): AroAccountSession {
  if (!responseBody || typeof responseBody !== 'object') {
    throw new Error('Malformed token refresh response')
  }

  if (responseBody.error) {
    const msg = responseBody.error.message || responseBody.error || 'Token refresh failed'
    throw new Error(`Session refresh rejected: ${redactAuthSecrets(String(msg))}`)
  }

  const nextIdToken = responseBody.id_token
  const nextRefreshToken = responseBody.refresh_token || currentSession.refreshToken
  const expiresInSec = Number(responseBody.expires_in) || 3600

  if (!nextIdToken || typeof nextIdToken !== 'string') {
    throw new Error('Invalid response from token refresh service: missing id_token')
  }

  const payload = decodeJwtPayload(nextIdToken)
  const expiresAt = typeof payload.exp === 'number' ? payload.exp * 1000 : Date.now() + expiresInSec * 1000

  return {
    ...currentSession,
    idToken: nextIdToken,
    refreshToken: nextRefreshToken,
    expiresAt
  }
}

/** Generate a PKCE verifier/challenge pair (S256, RFC 7636). */
export function generatePkcePair(): PkcePair {
  const verifier = crypto.randomBytes(32).toString('base64url')
  const challenge = crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url')

  return { verifier, challenge, method: 'S256' }
}

/** Build Google OAuth 2.0 authorization URL for RFC 8252 native app login. */
export function buildGoogleAuthorizeUrl(params: {
  clientId: string
  redirectUri: string
  challenge: string
  state: string
}): string {
  const q = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    code_challenge: params.challenge,
    code_challenge_method: 'S256',
    state: params.state,
    access_type: 'offline',
    prompt: 'select_account'
  })

  return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`
}

/** Exchange Google authorization code for Google ID token and access token. */
export async function exchangeGoogleCodeForTokens(
  params: {
    code: string
    verifier: string
    clientId: string
    clientSecret?: string
    redirectUri: string
  },
  fetcher = fetch
): Promise<{ id_token: string; access_token: string; refresh_token?: string }> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    code_verifier: params.verifier,
    grant_type: 'authorization_code',
    redirect_uri: params.redirectUri
  })

  if (params.clientSecret) {
    body.set('client_secret', params.clientSecret)
  }

  const res = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15000)
  })

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    throw new Error(
      `Google token exchange failed: ${redactAuthSecrets(errBody.error_description || errBody.error || `HTTP ${res.status}`)}`
    )
  }

  const data = await res.json()

  if (!data.id_token) {
    throw new Error('Google token response missing id_token')
  }

  return data
}

/**
 * Exchanges a Google ID token for a Firebase-issued ID token and refresh token
 * via Firebase Auth REST API (signInWithIdp).
 */
export async function exchangeGoogleCredentialForFirebaseSession(
  params: {
    googleIdToken: string
    apiKey: string
    expectedProjectId?: string
  },
  fetcher = fetch
): Promise<AroAccountSession> {
  const expectedProjectId = params.expectedProjectId || aroCloudFile.projectId
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(params.apiKey)}`

  const res = await fetcher(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postBody: `id_token=${encodeURIComponent(params.googleIdToken)}&providerId=google.com`,
      requestUri: 'http://localhost',
      returnIdpCredential: true,
      returnSecureToken: true
    }),
    signal: AbortSignal.timeout(15000)
  })

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}))
    const msg = errData?.error?.message || `HTTP ${res.status}`
    throw new Error(`Firebase signInWithIdp failed: ${redactAuthSecrets(msg)}`)
  }

  const data = await res.json()
  const idToken = data.idToken
  const refreshToken = data.refreshToken
  const uid = data.localId
  const email = data.email || ''
  const displayName = data.displayName || email.split('@')[0] || 'OLYQA User'
  const photoUrl = data.photoUrl
  const expiresInSec = Number(data.expiresIn) || 3600

  // Validate the Firebase-issued ID token claims
  const payload = decodeJwtPayload(idToken)
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`

  if (payload.iss !== expectedIssuer) {
    throw new Error(`Unexpected token issuer: expected ${expectedIssuer}`)
  }

  if (payload.aud !== expectedProjectId) {
    throw new Error(`Unexpected token audience: expected ${expectedProjectId}`)
  }

  const expiresAt = typeof payload.exp === 'number' ? payload.exp * 1000 : Date.now() + expiresInSec * 1000

  return {
    uid,
    email,
    displayName,
    photoUrl,
    idToken,
    refreshToken,
    expiresAt,
    projectId: expectedProjectId
  }
}
