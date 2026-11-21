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
  it('opens system browser and handles successful loopback callback', async () => {
    const { createServer, state } = makeFakeServerFactory()
    let openedUrl = ''

    const loginPromise = runAroFirebaseLogin(
      { authDomain: 'aro1-e35ac.firebaseapp.com', projectId: 'aro1-e35ac' },
      {
        openExternal: async url => {
          openedUrl = url
        },
        createServer
      }
    )

    expect(state.listening).toBe(true)
    expect(openedUrl).toBe('http://127.0.0.1:48999/login')

    // Simulate browser loading /login
    let servedHtml = ''
    const getReq: any = { method: 'GET', url: '/login' }
    const getRes: any = {
      writeHead: () => {},
      end: (data: string) => {
        servedHtml = data
      }
    }
    state.handler(getReq, getRes)
    expect(servedHtml).toContain('<!doctype html>')

    // Extract state from served HTML
    const match = servedHtml.match(/const state = "([^"]+)"/)
    expect(match).toBeTruthy()
    const extractedState = match![1]

    // Simulate browser POSTing callback
    const validJwt = createFakeJwt({
      sub: 'uid_aro_test',
      iss: 'https://securetoken.google.com/aro1-e35ac',
      aud: 'aro1-e35ac',
      exp: Math.floor(Date.now() / 1000) + 3600,
      email: 'user@aro.test',
      name: 'Aro Tester'
    })

    const postReq: any = new EventEmitter()
    postReq.method = 'POST'
    postReq.url = '/callback'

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
    postReq.emit(
      'data',
      JSON.stringify({
        state: extractedState,
        idToken: validJwt,
        refreshToken: 'rf_123',
        uid: 'uid_aro_test',
        email: 'user@aro.test'
      })
    )
    postReq.emit('end')

    const session = await loginPromise
    expect(session.uid).toBe('uid_aro_test')
    expect(session.email).toBe('user@aro.test')
    expect(session.displayName).toBe('Aro Tester')
    expect(postResStatus).toBe(200)
    expect(postResBody).toContain('"ok":true')
    expect(state.closed).toBe(true)
  })

  it('handles timeout when login does not complete in time', async () => {
    const { createServer, state } = makeFakeServerFactory()

    const loginPromise = runAroFirebaseLogin(
      { authDomain: 'aro1-e35ac.firebaseapp.com', projectId: 'aro1-e35ac' },
      {
        openExternal: async () => {},
        createServer,
        timeoutMs: 50 // 50ms timeout
      }
    )

    await expect(loginPromise).rejects.toThrow(/timed out/i)
    expect(state.closed).toBe(true)
  })

  it('handles direct native Google OAuth loopback redirect with code exchange', async () => {
    const { createServer, state } = makeFakeServerFactory(53333)
    let openedUrl = ''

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
        fetcher: fakeFetcher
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

    expect(resStatus).toBe(200)
    expect(resBody).toContain('Signed in to Aro')

    const session = await loginPromise
    expect(session.uid).toBe('uid_native_pkce')
    expect(session.email).toBe('pkce@aro.test')
    expect(session.displayName).toBe('PKCE Tester')
    expect(session.idToken).toBe(fakeJwt)
    expect(state.closed).toBe(true)
  })
})
