/**
 * Tests for electron/aro-firebase-login.ts
 */

import { EventEmitter } from 'node:events'

import { describe, expect, it } from 'vitest'

import { runAroFirebaseLogin } from './aro-firebase-login'

function createFakeJwt(claims: Record<string, any>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const sig = Buffer.from('fakesig123').toString('base64url')

  return `${header}.${payload}.${sig}`
}

function makeFakeServerFactory(port = 48999) {
  const state: any = {
    handler: null,
    listening: false,
    closed: false
  }

  const createServer: any = (handler: any) => {
    state.handler = handler
    const server: any = new EventEmitter()

    server.listen = (_port: number, _host: string, cb: () => void) => {
      state.listening = true
      cb()
    }

    server.address = () => ({ address: '127.0.0.1', family: 'IPv4', port })

    server.close = () => {
      state.closed = true
    }

    state.server = server

    return server
  }

  return { createServer, state }
}

describe('aro-firebase-login', () => {
  it('disables and rejects alternate Web SDK POST callback with HTTP 405', async () => {
    const { createServer, state } = makeFakeServerFactory()

    const loginPromise = runAroFirebaseLogin(
      {
        authDomain: 'aro1-e35ac.firebaseapp.com',
        projectId: 'aro1-e35ac',
        googleClientId: 'test.apps.googleusercontent.com',
        apiKey: 'test-key'
      },
      {
        openExternal: async () => {},
        createServer
      }
    )

    expect(state.listening).toBe(true)

    // Simulate browser attempting to POST callback
    const postReq: any = { method: 'POST', url: '/callback' }
    let postResStatus = 0
    let postResBody = ''

    const postRes: any = {
      writeHead: (status: number) => {
        postResStatus = status
      },
      end: (body: string) => {
        postResBody = body
      }
    }

    state.handler(postReq, postRes)

    expect(postResStatus).toBe(405)
    expect(postResBody).toContain('Web SDK POST callback is disabled')
    await expect(loginPromise).rejects.toThrow(/Web SDK POST callback is disabled/)
    expect(state.closed).toBe(true)
  })

  it('handles timeout when login does not complete in time', async () => {
    const { createServer, state } = makeFakeServerFactory()

    const loginPromise = runAroFirebaseLogin(
      {
        authDomain: 'aro1-e35ac.firebaseapp.com',
        projectId: 'aro1-e35ac',
        googleClientId: 'test.apps.googleusercontent.com',
        apiKey: 'test-key'
      },
      {
        openExternal: async () => {},
        createServer,
        timeoutMs: 50 // 50ms timeout
      }
    )

    await expect(loginPromise).rejects.toThrow(/timed out/i)
    expect(state.closed).toBe(true)
  })

  it('handles direct native Google OAuth loopback redirect and only shows success after exchange and storage complete', async () => {
    const { createServer, state } = makeFakeServerFactory(53333)
    let openedUrl = ''
    let sessionStored = false

    const fakeJwt = createFakeJwt({
      sub: 'uid_native_pkce',
      iss: 'https://securetoken.google.com/aro1-e35ac',
      aud: 'aro1-e35ac',
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: 'pkce@aro.test',
      name: 'PKCE Tester'
    })

    const fakeFetcher: any = async (url: string) => {
      if (url.includes('oauth2.googleapis.com/token')) {
        return {
          ok: true,
          json: async () => ({ id_token: 'google_id_99', access_token: 'google_at_99' })
        }
      }

      if (url.includes('identitytoolkit.googleapis.com/v1/accounts:signInWithIdp')) {
        return {
          ok: true,
          json: async () => ({
            idToken: fakeJwt,
            refreshToken: 'fb_refresh_99',
            localId: 'uid_native_pkce',
            email: 'pkce@aro.test',
            displayName: 'PKCE Tester',
            expiresIn: '3600'
          })
        }
      }

      throw new Error(`Unexpected url: ${url}`)
    }

    const loginPromise = runAroFirebaseLogin(
      {
        authDomain: 'aro1-e35ac.firebaseapp.com',
        projectId: 'aro1-e35ac',
        googleClientId: 'test-google-client-id.apps.googleusercontent.com',
        apiKey: 'test-api-key'
      },
      {
        openExternal: async url => {
          openedUrl = url
        },
        createServer,
        fetcher: fakeFetcher,
        onSessionAcquired: async session => {
          expect(session.uid).toBe('uid_native_pkce')
          sessionStored = true
        }
      }
    )

    expect(openedUrl).toContain('https://accounts.google.com/o/oauth2/v2/auth')
    expect(openedUrl).toContain('client_id=test-google-client-id.apps.googleusercontent.com')

    const stateMatch = openedUrl.match(/state=([^&]+)/)
    expect(stateMatch).toBeTruthy()
    const extractedState = stateMatch![1]

    // Simulate Google redirecting back to GET /callback?code=test_code&state=...
    const getReq: any = {
      method: 'GET',
      url: `/callback?code=test_auth_code&state=${extractedState}`
    }

    let resStatus = 0
    let resBody = ''

    const getRes: any = {
      writeHead: (status: number) => {
        resStatus = status
      },
      end: (body: string) => {
        resBody = body
      }
    }

    await state.handler(getReq, getRes)

    // Verify storage completed BEFORE success response was sent
    expect(sessionStored).toBe(true)
    expect(resStatus).toBe(200)
    expect(resBody).toContain('Signed in to OLYQA')

    const session = await loginPromise
    expect(session.uid).toBe('uid_native_pkce')
    expect(session.email).toBe('pkce@aro.test')
    expect(session.displayName).toBe('PKCE Tester')
    expect(session.idToken).toBe(fakeJwt)
    expect(state.closed).toBe(true)
  })

  it('never shows success and returns error page if credential exchange fails', async () => {
    const { createServer, state } = makeFakeServerFactory(53334)
    let openedUrl = ''

    const fakeFetcher: any = async () => {
      return {
        ok: false,
        status: 400,
        text: async () => 'invalid_grant'
      }
    }

    const loginPromise = runAroFirebaseLogin(
      {
        authDomain: 'aro1-e35ac.firebaseapp.com',
        projectId: 'aro1-e35ac',
        googleClientId: 'test-google-client-id.apps.googleusercontent.com',
        apiKey: 'test-api-key'
      },
      {
        openExternal: async url => {
          openedUrl = url
        },
        createServer,
        fetcher: fakeFetcher
      }
    )

    const stateMatch = openedUrl.match(/state=([^&]+)/)
    const extractedState = stateMatch![1]

    const getReq: any = {
      method: 'GET',
      url: `/callback?code=bad_code&state=${extractedState}`
    }

    let resStatus = 0
    let resBody = ''

    const getRes: any = {
      writeHead: (status: number) => {
        resStatus = status
      },
      end: (body: string) => {
        resBody = body
      }
    }

    await state.handler(getReq, getRes)

    expect(resStatus).toBe(500)
    expect(resBody).toContain('Sign-In Failed')
    expect(resBody).not.toContain('Signed in to OLYQA')

    await expect(loginPromise).rejects.toThrow()
    expect(state.closed).toBe(true)
  })
})
