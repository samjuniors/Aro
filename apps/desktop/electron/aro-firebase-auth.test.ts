/**
 * Tests for electron/aro-firebase-auth.ts
 */

import { describe, expect, it } from 'vitest'

import {
  buildGoogleAuthorizeUrl,
  buildLoopbackAuthHtml,
  buildRefreshRequest,
  decodeJwtPayload,
  exchangeGoogleCodeForTokens,
  exchangeGoogleCredentialForFirebaseSession,
  generatePkcePair,
  getDefaultFirebaseConfig,
  isSessionExpired,
  parseLoopbackAuthCallback,
  parseRefreshResponse,
  redactAuthSecrets
} from './aro-firebase-auth'

function createFakeJwt(claims: Record<string, any>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const sig = Buffer.from('fakesig123').toString('base64url')
  return `${header}.${payload}.${sig}`
}

describe('aro-firebase-auth', () => {
  it('returns default Firebase config for Aro project', () => {
    const config = getDefaultFirebaseConfig()
    expect(config.projectId).toBe('aro1-e35ac')
    expect(config.authDomain).toBe('aro1-e35ac.firebaseapp.com')
  })

  it('redacts tokens and keys from log strings', () => {
    const raw = 'Auth Bearer eyJhbGci.eyJzdWIi.xyz failed with key=AIzaSySecret and refresh_token=RT_123456'
    const redacted = redactAuthSecrets(raw)
    expect(redacted).not.toContain('eyJhbGci')
    expect(redacted).not.toContain('AIzaSySecret')
    expect(redacted).not.toContain('RT_123456')
    expect(redacted).toContain('[REDACTED_JWT]')
    expect(redacted).toContain('[REDACTED_KEY]')
    expect(redacted).toContain('[REDACTED_REFRESH_TOKEN]')
  })

  it('correctly assesses session expiry threshold', () => {
    const now = Date.now()
    const activeSession: any = { expiresAt: now + 600 * 1000 } // expires in 10m
    const nearExpirySession: any = { expiresAt: now + 120 * 1000 } // expires in 2m (within 5m default threshold)
    const expiredSession: any = { expiresAt: now - 1000 }

    expect(isSessionExpired(activeSession)).toBe(false)
    expect(isSessionExpired(nearExpirySession)).toBe(true)
    expect(isSessionExpired(expiredSession)).toBe(true)
  })

  it('decodes JWT payload accurately', () => {
    const jwt = createFakeJwt({ sub: 'user-123', iss: 'https://securetoken.google.com/aro1-e35ac' })
    const payload = decodeJwtPayload(jwt)
    expect(payload.sub).toBe('user-123')
    expect(payload.iss).toBe('https://securetoken.google.com/aro1-e35ac')
  })

  it('parses valid loopback callback and enforces CSRF state', () => {
    const validJwt = createFakeJwt({
      sub: 'uid_test_123',
      iss: 'https://securetoken.google.com/aro1-e35ac',
      aud: 'aro1-e35ac',
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: 'test@example.com',
      name: 'Test User'
    })

    const payload = {
      state: 'state_secret_abc',
      idToken: validJwt,
      refreshToken: 'rf_token_xyz',
      uid: 'uid_test_123',
      email: 'test@example.com'
    }

    const session = parseLoopbackAuthCallback(payload, 'state_secret_abc', 'aro1-e35ac')
    expect(session.uid).toBe('uid_test_123')
    expect(session.email).toBe('test@example.com')
    expect(session.displayName).toBe('Test User')
    expect(session.idToken).toBe(validJwt)
    expect(session.refreshToken).toBe('rf_token_xyz')
    expect(session.projectId).toBe('aro1-e35ac')
  })

  it('rejects loopback callback when state mismatches', () => {
    const validJwt = createFakeJwt({
      sub: 'uid_test_123',
      iss: 'https://securetoken.google.com/aro1-e35ac',
      aud: 'aro1-e35ac',
      exp: Math.floor(Date.now() / 1000) + 3600
    })

    expect(() => {
      parseLoopbackAuthCallback(
        { state: 'wrong_state', idToken: validJwt, refreshToken: 'rf_xyz' },
        'expected_state',
        'aro1-e35ac'
      )
    }).toThrow(/state mismatch/i)
  })

  it('rejects loopback callback when issuer or audience is not from Aro project', () => {
    const wrongIssuerJwt = createFakeJwt({
      sub: 'uid_123',
      iss: 'https://securetoken.google.com/wrong-project',
      aud: 'aro1-e35ac',
      exp: Math.floor(Date.now() / 1000) + 3600
    })

    expect(() => {
      parseLoopbackAuthCallback(
        { state: 's1', idToken: wrongIssuerJwt, refreshToken: 'rf_xyz' },
        's1',
        'aro1-e35ac'
      )
    }).toThrow(/Unexpected token issuer/i)
  })

  it('builds refresh request and parses refresh response', () => {
    const refreshReq = buildRefreshRequest('my_rf_token', 'my_api_key')
    expect(refreshReq.url).toContain('https://securetoken.googleapis.com/v1/token?key=my_api_key')
    expect(refreshReq.body).toContain('refresh_token=my_rf_token')

    const newJwt = createFakeJwt({
      sub: 'uid_123',
      iss: 'https://securetoken.google.com/aro1-e35ac',
      aud: 'aro1-e35ac',
      exp: Math.floor(Date.now() / 1000) + 3600
    })

    const currentSession: any = {
      uid: 'uid_123',
      email: 'a@b.com',
      idToken: 'old_id',
      refreshToken: 'my_rf_token',
      expiresAt: 1000
    }

    const nextSession = parseRefreshResponse(
      {
        id_token: newJwt,
        refresh_token: 'new_rf_token',
        expires_in: '3600'
      },
      currentSession
    )

    expect(nextSession.idToken).toBe(newJwt)
    expect(nextSession.refreshToken).toBe('new_rf_token')
    expect(nextSession.expiresAt).toBeGreaterThan(Date.now())
  })

  it('buildLoopbackAuthHtml includes safe config and callback URL', () => {
    const html = buildLoopbackAuthHtml(
      { authDomain: 'aro1-e35ac.firebaseapp.com', projectId: 'aro1-e35ac' },
      'my-test-state',
      45678
    )
    expect(html).toContain('http://127.0.0.1:45678/callback')
    expect(html).toContain('aro1-e35ac.firebaseapp.com')
    expect(html).toContain('my-test-state')
  })

  it('generates compliant PKCE pair and builds Google authorization URL', () => {
    const pkce = generatePkcePair()
    expect(pkce.method).toBe('S256')
    expect(pkce.verifier).toHaveLength(43)
    expect(pkce.challenge.length).toBeGreaterThan(32)

    const url = buildGoogleAuthorizeUrl({
      clientId: 'google-client-id.apps.googleusercontent.com',
      redirectUri: 'http://127.0.0.1:51234/callback',
      challenge: pkce.challenge,
      state: 'test_state_123'
    })

    expect(url).toContain('https://accounts.google.com/o/oauth2/v2/auth')
    expect(url).toContain('client_id=google-client-id.apps.googleusercontent.com')
    expect(url).toContain('code_challenge=' + pkce.challenge)
    expect(url).toContain('code_challenge_method=S256')
    expect(url).toContain('state=test_state_123')
  })

  it('exchanges Google code for tokens and Google credential for Firebase session', async () => {
    const fakeFetcher: any = async (url: string, opts: any) => {
      if (url.includes('oauth2.googleapis.com/token')) {
        expect(opts.method).toBe('POST')
        return {
          ok: true,
          json: async () => ({
            id_token: 'google_id_token_123',
            access_token: 'google_access_token_123'
          })
        }
      }
      if (url.includes('identitytoolkit.googleapis.com/v1/accounts:signInWithIdp')) {
        expect(url).toContain('key=fake_api_key')
        const body = JSON.parse(opts.body)
        expect(body.postBody).toContain('id_token=google_id_token_123')
        expect(body.postBody).toContain('providerId=google.com')

        const validFirebaseJwt = createFakeJwt({
          sub: 'firebase_uid_999',
          iss: 'https://securetoken.google.com/aro1-e35ac',
          aud: 'aro1-e35ac',
          exp: Math.floor(Date.now() / 1000) + 3600,
          email: 'googleuser@aro.test'
        })

        return {
          ok: true,
          json: async () => ({
            idToken: validFirebaseJwt,
            refreshToken: 'firebase_refresh_token_999',
            localId: 'firebase_uid_999',
            email: 'googleuser@aro.test',
            displayName: 'Google User',
            expiresIn: '3600'
          })
        }
      }
      throw new Error(`Unexpected url: ${url}`)
    }

    const googleTokens = await exchangeGoogleCodeForTokens(
      {
        code: 'auth_code_from_google',
        verifier: 'my_pkce_verifier',
        clientId: 'my_client_id',
        redirectUri: 'http://127.0.0.1:51234/callback'
      },
      fakeFetcher
    )
    expect(googleTokens.id_token).toBe('google_id_token_123')

    const firebaseSession = await exchangeGoogleCredentialForFirebaseSession(
      {
        googleIdToken: googleTokens.id_token,
        apiKey: 'fake_api_key',
        expectedProjectId: 'aro1-e35ac'
      },
      fakeFetcher
    )

    expect(firebaseSession.uid).toBe('firebase_uid_999')
    expect(firebaseSession.email).toBe('googleuser@aro.test')
    expect(firebaseSession.displayName).toBe('Google User')
    expect(firebaseSession.refreshToken).toBe('firebase_refresh_token_999')
    expect(firebaseSession.projectId).toBe('aro1-e35ac')
  })
})
