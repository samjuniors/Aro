/**
 * aro-firebase-auth.ts
 *
 * Pure, electron-free helpers for Aro Desktop's Firebase OIDC authentication flow:
 * system-browser Google Sign-In via loopback callback, token validation, session
 * structure, and Secure Token refresh.
 *
 * Kept standalone (no `import 'electron'`) so all logic is unit-testable via
 * vitest/Node without booting Electron — following the exact architecture of
 * native-oauth.ts and native-token-store.ts.
 */

import crypto from 'node:crypto'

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

const DEFAULT_FIREBASE_PROJECT_ID = 'aro1-e35ac'

/** Default Firebase Web config for Aro (public client identifiers, not secrets). */
export function getDefaultFirebaseConfig(): FirebaseClientConfig {
  return {
    projectId: DEFAULT_FIREBASE_PROJECT_ID,
    authDomain: `${DEFAULT_FIREBASE_PROJECT_ID}.firebaseapp.com`
  }
}

/** Redact JWT and API keys from error messages, URLs and logs. */
export function redactAuthSecrets(input: string): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/gi, '$1[REDACTED_JWT]')
    .replace(/(key=)[A-Za-z0-9_-]+/gi, '$1[REDACTED_KEY]')
    .replace(/(id_token=)[A-Za-z0-9_.-]+/gi, '$1[REDACTED_ID_TOKEN]')
    .replace(/(refresh_token=)[A-Za-z0-9_.-]+/gi, '$1[REDACTED_REFRESH_TOKEN]')
    .replace(/(X-Aro-Provider-Key:\s*)[^\s\r\n]+/gi, '$1[REDACTED_PROVIDER_KEY]')
}

/** Check if session has expired or is about to expire within threshold seconds (default 300s = 5m). */
export function isSessionExpired(session: AroAccountSession, thresholdSeconds = 300): boolean {
  if (!session || typeof session.expiresAt !== 'number') return true
  return Date.now() >= session.expiresAt - thresholdSeconds * 1000
}

/** Base64url decoder without external dependencies. */
export function b64urlDecode(value: string): string {
  if (typeof value !== 'string') throw new Error('Invalid base64url input')
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  return Buffer.from(padded, 'base64').toString('utf8')
}

/** Decodes JWT payload without verifying signature (signature is strictly verified by Cloudflare Worker). */
export function decodeJwtPayload(token: string): Record<string, any> {
  if (typeof token !== 'string') throw new Error('Invalid token')
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Malformed JWT structure')
  try {
    return JSON.parse(b64urlDecode(parts[1]))
  } catch {
    throw new Error('Failed to parse JWT payload')
  }
}

/**
 * Validates the callback body posted to loopback server by the browser sign-in page.
 * Enforces CSRF state match and verifies Firebase token claims (issuer, audience, expiry).
 */
export function parseLoopbackAuthCallback(
  body: any,
  expectedState: string,
  expectedProjectId = DEFAULT_FIREBASE_PROJECT_ID
): AroAccountSession {
  if (!body || typeof body !== 'object') {
    throw new Error('Invalid callback payload')
  }

  if (body.error) {
    const errorMsg = typeof body.error === 'string' ? body.error : body.error.message || 'Authentication failed'
    throw new Error(`Authentication rejected: ${redactAuthSecrets(errorMsg)}`)
  }

  if (!body.state || body.state !== expectedState) {
    throw new Error('Authentication state mismatch (possible CSRF attack)')
  }

  const idToken = String(body.idToken || '')
  const refreshToken = String(body.refreshToken || '')
  if (!idToken || idToken.length < 32) {
    throw new Error('Missing or invalid idToken in callback payload')
  }

  const payload = decodeJwtPayload(idToken)
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`

  if (payload.iss !== expectedIssuer) {
    throw new Error(`Unexpected token issuer: expected ${expectedIssuer}`)
  }
  if (payload.aud !== expectedProjectId) {
    throw new Error(`Unexpected token audience: expected ${expectedProjectId}`)
  }

  const nowSec = Math.floor(Date.now() / 1000)
  if (typeof payload.exp === 'number' && payload.exp <= nowSec) {
    throw new Error('Received expired ID token')
  }

  const uid = String(payload.sub || payload.user_id || body.uid || '')
  if (!uid) {
    throw new Error('Missing user id in token claims')
  }

  const email = String(payload.email || body.email || '')
  const displayName = String(payload.name || body.displayName || email.split('@')[0] || 'Aro User')
  const photoUrl = typeof payload.picture === 'string' ? payload.picture : body.photoUrl

  const expiresAt = typeof payload.exp === 'number' ? payload.exp * 1000 : Date.now() + 3600 * 1000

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

/**
 * Constructs the secure token refresh request options for Google Secure Token API.
 * Refreshing an ID token requires only the public API key and the refresh token.
 */
export function buildRefreshRequest(
  refreshToken: string,
  apiKey: string
): { url: string; method: string; headers: Record<string, string>; body: string } {
  if (!refreshToken) throw new Error('Missing refresh token')
  if (!apiKey) throw new Error('Firebase API key is required to refresh session')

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
    throw new Error(`Google token exchange failed: ${redactAuthSecrets(errBody.error_description || errBody.error || `HTTP ${res.status}`)}`)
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
  const expectedProjectId = params.expectedProjectId || DEFAULT_FIREBASE_PROJECT_ID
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
  const displayName = data.displayName || email.split('@')[0] || 'Aro User'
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

/**
 * Generates the clean, secure, self-contained HTML page served by the loopback server.
 * Uses Firebase Auth CDN to invoke Google Sign-In with external browser, then sends
 * the tokens to http://127.0.0.1:<port>/callback.
 */
export function buildLoopbackAuthHtml(
  config: FirebaseClientConfig,
  state: string,
  port: number
): string {
  const safeConfig = JSON.stringify({
    apiKey: config.apiKey || '',
    authDomain: config.authDomain,
    projectId: config.projectId
  })

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Aro - Sign In</title>
  <style>
    :root {
      --bg: #0d0f12;
      --card-bg: #16191f;
      --border: #262a33;
      --text: #e6edf3;
      --text-muted: #8b949e;
      --accent: #388bfd;
      --accent-hover: #58a6ff;
      --success: #238636;
      --error: #da3633;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 1.5rem;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      max-width: 420px;
      width: 100%;
      padding: 2.5rem 2rem;
      text-align: center;
      box-shadow: 0 8px 24px rgba(0,0,0,0.4);
    }
    .logo {
      font-size: 2rem;
      font-weight: 700;
      letter-spacing: -0.03em;
      margin-bottom: 0.5rem;
      background: linear-gradient(135deg, #fff 0%, #a5b4fc 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .subtitle {
      color: var(--text-muted);
      font-size: 0.95rem;
      margin-bottom: 2rem;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      width: 100%;
      padding: 0.85rem 1.25rem;
      border-radius: 8px;
      font-size: 0.95rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
      border: 1px solid var(--border);
      background: #ffffff;
      color: #1f2328;
    }
    .btn:hover { background: #f3f4f6; }
    .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .status {
      margin-top: 1.5rem;
      font-size: 0.9rem;
      min-height: 1.5rem;
    }
    .status.error { color: var(--error); }
    .status.success { color: var(--success); font-weight: 600; }
    .spinner {
      display: inline-block;
      width: 16px;
      height: 16px;
      border: 2px solid rgba(0,0,0,0.1);
      border-top-color: currentColor;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
  <script type="module">
    import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js'
    import { getAuth, signInWithPopup, GoogleAuthProvider } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js'

    const config = ${safeConfig}
    const state = ${JSON.stringify(state)}
    const callbackUrl = 'http://127.0.0.1:${port}/callback'

    const statusEl = document.getElementById('status')
    const loginBtn = document.getElementById('login-btn')

    function setStatus(text, type = '') {
      statusEl.textContent = text
      statusEl.className = 'status ' + type
    }

    async function triggerSignIn() {
      if (!config.apiKey) {
        setStatus('Firebase API Key not configured. Please supply an API key in Aro Settings.', 'error')
        return
      }

      loginBtn.disabled = true
      setStatus('Waiting for Google authorization...', '')

      try {
        const app = initializeApp(config)
        const auth = getAuth(app)
        const provider = new GoogleAuthProvider()
        provider.setCustomParameters({ prompt: 'select_account' })

        const cred = await signInWithPopup(auth, provider)
        const user = cred.user
        const idToken = await user.getIdToken(true)
        const refreshToken = user.refreshToken

        setStatus('Securing session in Aro...', '')

        const res = await fetch(callbackUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state,
            idToken,
            refreshToken,
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoUrl: user.photoURL
          })
        })

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.error?.message || 'Failed to complete session storage')
        }

        setStatus('✓ Signed in successfully! You can close this window.', 'success')
        loginBtn.style.display = 'none'
        setTimeout(() => window.close(), 1200)
      } catch (err) {
        console.error(err)
        loginBtn.disabled = false
        setStatus(err.message || 'Sign in failed. Please try again.', 'error')
      }
    }

    loginBtn.addEventListener('click', triggerSignIn)
    // Auto-trigger if API key is present
    if (config.apiKey) {
      triggerSignIn()
    }
  </script>
</head>
<body>
  <div class="card">
    <div class="logo">Aro</div>
    <div class="subtitle">Sign in with your Google account</div>
    <button id="login-btn" class="btn">
      <svg width="18" height="18" viewBox="0 0 18 18">
        <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.616z"/>
        <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
        <path fill="#FBBC05" d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707s.102-1.167.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"/>
        <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.166 6.656 3.58 9 3.58z"/>
      </svg>
      Sign in with Google
    </button>
    <div id="status" class="status"></div>
  </div>
</body>
</html>`
}
