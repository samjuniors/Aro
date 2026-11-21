/**
 * aro-firebase-login.ts
 *
 * Driver for Aro Desktop's secure external-browser Firebase Google authentication flow:
 * Binds an ephemeral loopback HTTP listener on 127.0.0.1, opens the system browser,
 * handles Google Sign-In completion, and securely returns the authenticated AroAccountSession.
 *
 * Supports both:
 * 1. Direct RFC 8252 Google OAuth with PKCE -> Firebase signInWithIdp credential exchange.
 * 2. Web popup loopback landing page flow via Firebase Auth JS SDK.
 *
 * Mirrors the tested dependency-injection pattern of native-oauth-login.ts.
 */

import crypto from 'node:crypto'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

import {
  type AroAccountSession,
  buildGoogleAuthorizeUrl,
  buildLoopbackAuthHtml,
  exchangeGoogleCodeForTokens,
  exchangeGoogleCredentialForFirebaseSession,
  type FirebaseClientConfig,
  generatePkcePair,
  parseLoopbackAuthCallback,
  redactAuthSecrets
} from './aro-firebase-auth'

const DEFAULT_LOGIN_TIMEOUT_MS = 5 * 60 * 1000

export interface AroFirebaseLoginDeps {
  openExternal: (url: string) => Promise<void>
  createServer?: typeof http.createServer
  timeoutMs?: number
  rememberLog?: (line: string) => void
  fetcher?: typeof fetch
}

const SUCCESS_HTML =
  '<!doctype html><meta charset="utf-8"><title>Signed in to Aro</title>' +
  '<body style="font:15px system-ui;background:#0d0f12;color:#e6edf3;display:flex;align-items:center;justify-content:center;height:90vh;text-align:center">' +
  '<div><h2 style="color:#58a6ff;margin-bottom:0.5rem">&#10003; Signed in to Aro</h2>' +
  '<p style="color:#8b949e">You can close this window and return to the application.</p>' +
  '<script>setTimeout(()=>window.close(),1500)</script></div></body>'

/**
 * Runs the ephemeral loopback server on 127.0.0.1, opens the system browser,
 * and waits for the user to complete Google Sign-In.
 */
export async function runAroFirebaseLogin(
  config: FirebaseClientConfig,
  deps: AroFirebaseLoginDeps
): Promise<AroAccountSession> {
  const createServer = deps.createServer || http.createServer
  const timeoutMs = deps.timeoutMs ?? DEFAULT_LOGIN_TIMEOUT_MS
  const log = deps.rememberLog || (() => undefined)
  const fetcher = deps.fetcher || fetch
  const state = crypto.randomBytes(24).toString('base64url')

  // Generate PKCE pair for native Google OAuth flow
  const { verifier, challenge } = generatePkcePair()

  return new Promise<AroAccountSession>((resolve, reject) => {
    let settled = false
    let timer: NodeJS.Timeout | null = null
    let redirectUri = ''

    const server = createServer(async (req, res) => {
      const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1')

      // 1. Direct Google OAuth redirect callback (RFC 8252 GET /callback?code=...&state=...)
      if (req.method === 'GET' && parsedUrl.pathname === '/callback' && parsedUrl.searchParams.has('code')) {
        const returnedState = parsedUrl.searchParams.get('state')
        const code = parsedUrl.searchParams.get('code') || ''
        const error = parsedUrl.searchParams.get('error')

        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(`<h2>Authentication error: ${redactAuthSecrets(error)}</h2>`)
          fail(new Error(`Google authorization rejected: ${redactAuthSecrets(error)}`))
          return
        }

        if (!returnedState || returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end('<h2>State mismatch (CSRF)</h2>')
          fail(new Error('State mismatch in Google OAuth callback'))
          return
        }

        // Respond immediately with success close page
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store'
        })
        res.end(SUCCESS_HTML)

        try {
          if (!config.googleClientId) {
            throw new Error('Missing Google Client ID for code exchange')
          }
          if (!config.apiKey) {
            throw new Error('Missing Firebase API key for ID token exchange')
          }

          log('[aro-auth] Exchanging authorization code with Google token endpoint...')
          const googleTokens = await exchangeGoogleCodeForTokens({
            code,
            verifier,
            clientId: config.googleClientId,
            clientSecret: config.googleClientSecret,
            redirectUri
          }, fetcher)

          log('[aro-auth] Exchanging Google credential for Firebase ID token...')
          const session = await exchangeGoogleCredentialForFirebaseSession({
            googleIdToken: googleTokens.id_token,
            apiKey: config.apiKey,
            expectedProjectId: config.projectId
          }, fetcher)

          finishWith(session)
        } catch (err: any) {
          fail(err instanceof Error ? err : new Error(redactAuthSecrets(String(err))))
        }
        return
      }

      // 2. Handle loopback sign-in page request (Web landing fallback)
      if (req.method === 'GET' && (parsedUrl.pathname === '/' || parsedUrl.pathname === '/login')) {
        const addr = server.address() as AddressInfo | null
        const port = addr?.port || 0
        const html = buildLoopbackAuthHtml(config, state, port)

        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store, must-revalidate',
          'X-Content-Type-Options': 'nosniff'
        })
        res.end(html)
        return
      }

      // 3. Handle loopback token callback from Firebase Web SDK (POST /callback)
      if (req.method === 'POST' && parsedUrl.pathname === '/callback') {
        let bodyRaw = ''
        req.on('data', chunk => {
          bodyRaw += chunk
          if (bodyRaw.length > 64 * 1024) {
            req.destroy()
            fail(new Error('Callback payload exceeds limit'))
          }
        })

        req.on('end', () => {
          if (settled) return

          try {
            const body = JSON.parse(bodyRaw)
            const session = parseLoopbackAuthCallback(body, state, config.projectId)

            res.writeHead(200, {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store'
            })
            res.end(JSON.stringify({ ok: true }))

            finishWith(session)
          } catch (err: any) {
            const cleanErr = redactAuthSecrets(err?.message || String(err))
            res.writeHead(400, {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store'
            })
            res.end(JSON.stringify({ error: { message: cleanErr } }))
            fail(new Error(cleanErr))
          }
        })
        return
      }

      // Fallback response for other paths (favicon, etc.)
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not Found')
    })

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      try {
        server.close()
      } catch {
        // server already closed
      }
    }

    const fail = (error: Error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }

    const finishWith = (session: AroAccountSession) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(session)
    }

    server.on('error', err => fail(err instanceof Error ? err : new Error(String(err))))

    // Bind strictly to loopback interface on an ephemeral port
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo | null
      if (!addr || typeof addr === 'string') {
        fail(new Error('Failed to bind loopback listener for Aro Firebase login'))
        return
      }

      redirectUri = `http://127.0.0.1:${addr.port}/callback`
      log(`[aro-auth] loopback server listening on 127.0.0.1:${addr.port}; opening system browser`)

      timer = setTimeout(() => {
        fail(new Error('Aro sign-in timed out. Please try again.'))
      }, timeoutMs)

      // If Google Client ID is configured, use direct RFC 8252 Google OAuth URL
      // Otherwise fall back to loopback Web landing page
      const targetUrl = config.googleClientId
        ? buildGoogleAuthorizeUrl({
            clientId: config.googleClientId,
            redirectUri,
            challenge,
            state
          })
        : `http://127.0.0.1:${addr.port}/login`

      deps.openExternal(targetUrl).catch(err => {
        fail(new Error(`Failed to open system browser: ${err instanceof Error ? err.message : String(err)}`))
      })
    })
  })
}
