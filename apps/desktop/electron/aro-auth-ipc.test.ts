/**
 * Tests for electron/aro-auth-ipc.ts
 */

import { describe, expect, it, vi } from 'vitest'

import type { AroAccountStoreIo } from './aro-account-store'
import { ARO_AUTH_CHANNELS, registerAroAuthIpc } from './aro-auth-ipc'
import type { AroAccountSession } from './aro-firebase-auth'

function createFakeStoreIo(): { io: AroAccountStoreIo; getRaw: () => string } {
  let disk = '{}'

  const io: AroAccountStoreIo = {
    encrypt: (txt: string) => ({ encoding: 'safeStorage', value: Buffer.from(txt).toString('base64') }),
    decrypt: (sec: any) => (sec?.value ? Buffer.from(sec.value, 'base64').toString('utf8') : ''),
    readStoreText: () => disk,
    writeStoreText: (t: string) => {
      disk = t
    }
  }

  return { io, getRaw: () => disk }
}

describe('aro-auth-ipc', () => {
  it('registers all auth and gateway IPC channels', () => {
    const handlers = new Map<string, Function>()

    const ipcMain: any = {
      handle: (channel: string, fn: Function) => {
        handlers.set(channel, fn)
      },
      removeHandler: (channel: string) => {
        handlers.delete(channel)
      }
    }

    const { io } = createFakeStoreIo()

    const unregister = registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {},
      storeIo: io
    })

    expect(handlers.size).toBe(10)
    expect(handlers.has(ARO_AUTH_CHANNELS.login)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.getSession)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.logout)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.gatewayGetConfig)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.gatewayUsage)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.gatewayCancelStream)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.gatewayCallAi)).toBe(true)

    unregister()
    expect(handlers.size).toBe(0)
  })

  it('getSession and logout handle session lifecycle accurately', async () => {
    const handlers = new Map<string, Function>()

    const ipcMain: any = {
      handle: (channel: string, fn: Function) => {
        handlers.set(channel, fn)
      }
    }

    const { io } = createFakeStoreIo()

    const session: AroAccountSession = {
      uid: 'user_ipc_test',
      email: 'ipc@aro.test',
      displayName: 'IPC Test User',
      idToken: 'fake.id.token',
      refreshToken: 'fake.rf.token',
      expiresAt: Date.now() + 3600 * 1000,
      projectId: 'aro1-e35ac'
    }

    // Pre-populate store
    io.writeStoreText(
      JSON.stringify({
        default: io.encrypt(JSON.stringify(session))
      })
    )

    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {},
      storeIo: io
    })

    // Call getSession
    const getSessionFn = handlers.get(ARO_AUTH_CHANNELS.getSession)!
    const res = await getSessionFn({}, 'default')
    expect(res.ok).toBe(true)
    expect(res.account.email).toBe('ipc@aro.test')
    expect(res.account.uid).toBe('user_ipc_test')
    expect(res.account.idToken).toBeUndefined() // Raw idToken must never be returned across IPC

    // Call logout
    const logoutFn = handlers.get(ARO_AUTH_CHANNELS.logout)!
    const logoutRes = await logoutFn({}, 'default')
    expect(logoutRes.ok).toBe(true)

    // Call getSession again
    const postLogoutRes = await getSessionFn({}, 'default')
    expect(postLogoutRes.ok).toBe(true)
    expect(postLogoutRes.account).toBeNull()
  })

  it('never forwards Firebase tokens or BYOK keys to renderer-selected external origins', async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()

    const session: AroAccountSession = {
      uid: 'pinned-user',
      email: 'pinned@aro.test',
      displayName: 'Pinned User',
      idToken: 'fake.id.token',
      refreshToken: 'fake.rf.token',
      expiresAt: Date.now() + 3600000,
      projectId: 'aro1-e35ac'
    }

    io.writeStoreText(JSON.stringify({ default: io.encrypt(JSON.stringify(session)) }))
    let networkCalls = 0
    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {},
      storeIo: io,
      trustedGatewayUrl: 'https://aro-cloud.example.workers.dev',
      fetcher: (async () => {
        networkCalls++

        return Response.json({ subject: 'pinned-user', mode: 'bring_your_own_key', managed_billing: false })
      }) as typeof fetch
    })
    const malicious = 'https://attacker.example'
    const me = await handlers.get(ARO_AUTH_CHANNELS.gatewayMe)!({}, malicious, 'default')
    expect(me.ok).toBe(false)

    const ai = await handlers.get(ARO_AUTH_CHANNELS.gatewayCallAi)!(
      {},
      {
        gatewayUrl: malicious,
        route: '/v1/ai/openai/chat/completions',
        providerKey: 'private-provider-key',
        body: { model: 'some-model' }
      }
    )

    expect(ai.ok).toBe(false)
    const ready = await handlers.get(ARO_AUTH_CHANNELS.gatewayReady)!({}, malicious)
    expect(ready.ok).toBe(false)
    expect(networkCalls).toBe(0)

    const trusted = await handlers.get(ARO_AUTH_CHANNELS.gatewayMe)!(
      {},
      'https://aro-cloud.example.workers.dev',
      'default'
    )
    expect(trusted.ok).toBe(true)
    expect(networkCalls).toBe(1)
  })

  it('rejects alternate Firebase project overrides without starting a browser login', async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()
    let browserOpens = 0
    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {
        browserOpens++
      },
      storeIo: io,
      defaultConfig: { projectId: 'aro1-e35ac', authDomain: 'aro1-e35ac.firebaseapp.com' }
    })
    const res = await handlers.get(ARO_AUTH_CHANNELS.login)!({}, { projectId: 'attacker-project' }, 'default')
    expect(res.ok).toBe(false)
    expect(browserOpens).toBe(0)
  })

  it('a build with empty public config says "not configured", opens no browser and offers no gateway', async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()
    let browserOpens = 0
    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {
        browserOpens++
      },
      storeIo: io,
      trustedGatewayUrl: undefined,
      defaultConfig: { projectId: 'aro1-e35ac', authDomain: 'aro1-e35ac.firebaseapp.com' }
    })

    const res = await handlers.get(ARO_AUTH_CHANNELS.login)!({}, undefined, 'default')
    expect(res).toMatchObject({ ok: false, error: expect.stringMatching(/not configured/) })
    expect(browserOpens).toBe(0)
    expect((await handlers.get(ARO_AUTH_CHANNELS.gatewayGetConfig)!({})).trustedGatewayUrl).toBeFalsy()
  })

  it("rejects a renderer-supplied API key or OAuth client: sign-in uses only main's shipped identity", async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()
    const opened: string[] = []
    registerAroAuthIpc({
      ipcMain,
      // Records the consent URL, then fails so an accepted login ends at once instead of waiting for a callback.
      openExternal: async url => {
        opened.push(url)
        throw new Error('no browser in tests')
      },
      storeIo: io,
      defaultConfig: {
        projectId: 'aro1-e35ac',
        authDomain: 'aro1-e35ac.firebaseapp.com',
        apiKey: 'shipped-key',
        googleClientId: 'shipped.apps.googleusercontent.com'
      }
    })

    for (const override of [{ apiKey: 'attacker-key' }, { googleClientId: 'attacker.apps.googleusercontent.com' }]) {
      expect((await handlers.get(ARO_AUTH_CHANNELS.login)!({}, override, 'default')).ok).toBe(false)
    }

    expect(opened).toEqual([])

    await handlers.get(ARO_AUTH_CHANNELS.login)!({}, undefined, 'default')
    expect(opened).toHaveLength(1)
    expect(new URL(opened[0]).searchParams.get('client_id')).toBe('shipped.apps.googleusercontent.com')
  })

  it('never returns or uses an expired token when token refresh fails', async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()

    // Expired session (expiresAt is in the past)
    const expiredSession: AroAccountSession = {
      uid: 'expired-user',
      email: 'expired@aro.test',
      displayName: 'Expired User',
      idToken: 'expired.token.jwt',
      refreshToken: 'expired.rf.token',
      expiresAt: Date.now() - 10000,
      projectId: 'aro1-e35ac'
    }

    io.writeStoreText(JSON.stringify({ default: io.encrypt(JSON.stringify(expiredSession)) }))

    // Fetcher fails refresh
    const fakeFetcher: any = async () => {
      return {
        ok: false,
        status: 400,
        text: async () => 'TOKEN_EXPIRED'
      }
    }

    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {},
      storeIo: io,
      trustedGatewayUrl: 'https://aro-cloud.example.workers.dev',
      defaultConfig: { projectId: 'aro1-e35ac', authDomain: 'aro1-e35ac.firebaseapp.com', apiKey: 'test-key' },
      fetcher: fakeFetcher
    })

    // getSession must return account: null, NOT the expired account
    const getSessionRes = await handlers.get(ARO_AUTH_CHANNELS.getSession)!({}, 'default')
    expect(getSessionRes.ok).toBe(true)
    expect(getSessionRes.account).toBeNull()

    // gateway calls must fail because session is invalid
    const meRes = await handlers.get(ARO_AUTH_CHANNELS.gatewayMe)!(
      {},
      'https://aro-cloud.example.workers.dev',
      'default'
    )
    expect(meRes.ok).toBe(false)
    expect(meRes.error).toContain('Not logged in')
  })

  it('streams AI chunks over IPC and supports stream cancellation', async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()

    const validSession: AroAccountSession = {
      uid: 'stream-user',
      email: 'stream@aro.test',
      displayName: 'Stream User',
      idToken: 'valid.token.jwt',
      refreshToken: 'valid.rf.token',
      expiresAt: Date.now() + 3600000,
      projectId: 'aro1-e35ac'
    }

    io.writeStoreText(JSON.stringify({ default: io.encrypt(JSON.stringify(validSession)) }))

    const sentEvents: Array<{ channel: string; data: any }> = []

    const fakeSender = {
      isDestroyed: () => false,
      send: (channel: string, data: any) => {
        sentEvents.push({ channel, data })
      }
    }

    // Create a mock readable stream
    const encoder = new TextEncoder()

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: chunk 1\n\n'))
        controller.enqueue(encoder.encode('data: chunk 2\n\n'))
        controller.close()
      }
    })

    const fakeFetcher: any = async (url: string, opts: any) => {
      if (url.includes('/v1/ai/openai/chat/completions')) {
        return new Response(stream, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' }
        })
      }

      throw new Error(`Unexpected url: ${url}`)
    }

    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {},
      storeIo: io,
      trustedGatewayUrl: 'https://aro-cloud.example.workers.dev',
      fetcher: fakeFetcher
    })

    const streamResult = await handlers.get(ARO_AUTH_CHANNELS.gatewayCallAi)!(
      { sender: fakeSender },
      {
        gatewayUrl: 'https://aro-cloud.example.workers.dev',
        route: '/v1/ai/openai/chat/completions',
        providerKey: 'sk-test-provider-key',
        body: { model: 'gpt-4o', stream: true },
        streamId: 'test-stream-123'
      }
    )

    expect(streamResult.ok).toBe(true)
    expect(streamResult.done).toBe(true)

    // Check sent chunks
    const chunkEvents = sentEvents.filter(e => e.channel === ARO_AUTH_CHANNELS.gatewayStreamChunk)
    expect(chunkEvents.length).toBeGreaterThanOrEqual(2)
    expect(chunkEvents[0].data.chunk).toContain('data: chunk 1')
    expect(chunkEvents[chunkEvents.length - 1].data.done).toBe(true)

    // Verify cancellation channel
    const cancelRes = await handlers.get(ARO_AUTH_CHANNELS.gatewayCancelStream)!({}, 'test-stream-123')
    expect(cancelRes.ok).toBe(false) // stream already completed
  })

  it('exposes gateway config and falls back to trusted gateway URL when omitted', async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()

    const session: AroAccountSession = {
      uid: 'user_fallback',
      email: 'user@aro.test',
      displayName: 'User Fallback',
      idToken: 'valid.token',
      refreshToken: 'valid.rf',
      expiresAt: Date.now() + 3600000,
      projectId: 'aro1-e35ac'
    }

    io.writeStoreText(JSON.stringify({ default: io.encrypt(JSON.stringify(session)) }))

    let receivedUrl = ''
    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {},
      storeIo: io,
      trustedGatewayUrl: 'https://aro-cloud.example.workers.dev',
      fetcher: (async (url: string) => {
        receivedUrl = url

        return Response.json({ status: 'ready', ai: true })
      }) as typeof fetch
    })

    // Test gatewayGetConfig
    const configRes = await handlers.get(ARO_AUTH_CHANNELS.gatewayGetConfig)!({})
    expect(configRes.ok).toBe(true)
    expect(configRes.trustedGatewayUrl).toBe('https://aro-cloud.example.workers.dev')

    // Test gatewayReady without passing gatewayUrl (falls back to trustedGatewayUrl)
    const readyRes = await handlers.get(ARO_AUTH_CHANNELS.gatewayReady)!({}, '')
    expect(readyRes.ok).toBe(true)
    expect(receivedUrl).toBe('https://aro-cloud.example.workers.dev/ready')
  })

  it('rejects stream ID collisions and enforces cancellation window and profile ownership', async () => {
    const handlers = new Map<string, Function>()
    const ipcMain: any = { handle: (channel: string, fn: Function) => handlers.set(channel, fn) }
    const { io } = createFakeStoreIo()

    const sessionA: AroAccountSession = {
      uid: 'user_a',
      email: 'a@aro.test',
      displayName: 'User A',
      idToken: 'token.a',
      refreshToken: 'rf.a',
      expiresAt: Date.now() + 3600000,
      projectId: 'aro1-e35ac'
    }

    io.writeStoreText(
      JSON.stringify({
        profile_a: io.encrypt(JSON.stringify(sessionA))
      })
    )

    // Hanging stream that waits for abort signal
    const fakeFetcher: any = async (_url: string, opts: any) => {
      const stream = new ReadableStream({
        start(controller) {
          opts.signal.addEventListener('abort', () => {
            controller.error(new Error('Aborted by client'))
          })
        }
      })

      return new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' }
      })
    }

    registerAroAuthIpc({
      ipcMain,
      openExternal: async () => {},
      storeIo: io,
      trustedGatewayUrl: 'https://aro-cloud.example.workers.dev',
      fetcher: fakeFetcher
    })

    const senderWindow1 = {
      id: 101,
      isDestroyed: () => false,
      send: vi.fn(),
      once: vi.fn()
    }

    const senderWindow2 = {
      id: 202,
      isDestroyed: () => false,
      send: vi.fn(),
      once: vi.fn()
    }

    // Start long-running stream from window 1 under profile_a
    const streamCallPromise = handlers.get(ARO_AUTH_CHANNELS.gatewayCallAi)!(
      { sender: senderWindow1 },
      {
        route: '/v1/ai/openai/chat/completions',
        providerKey: 'sk-test-key',
        body: { model: 'gpt-4o', stream: true },
        profileKey: 'profile_a',
        streamId: 'stream-collision-test'
      }
    )

    // Attempt to start a second stream with the exact same streamId (collision)
    const collisionRes = await handlers.get(ARO_AUTH_CHANNELS.gatewayCallAi)!(
      { sender: senderWindow1 },
      {
        route: '/v1/ai/openai/chat/completions',
        providerKey: 'sk-test-key',
        body: { model: 'gpt-4o', stream: true },
        profileKey: 'profile_a',
        streamId: 'stream-collision-test'
      }
    )

    expect(collisionRes.ok).toBe(false)
    expect(collisionRes.error).toContain('Stream ID collision')

    // Attempt cancellation from window 2 (different window) -> must be rejected
    const cancelDiffWindow = await handlers.get(ARO_AUTH_CHANNELS.gatewayCancelStream)!(
      { sender: senderWindow2 },
      'stream-collision-test',
      'profile_a'
    )

    expect(cancelDiffWindow.ok).toBe(false)
    expect(cancelDiffWindow.error).toContain('Unauthorized: cannot cancel a stream owned by another window')

    // Attempt cancellation with different profile -> must be rejected
    const cancelDiffProfile = await handlers.get(ARO_AUTH_CHANNELS.gatewayCancelStream)!(
      { sender: senderWindow1 },
      'stream-collision-test',
      'profile_b'
    )

    expect(cancelDiffProfile.ok).toBe(false)
    expect(cancelDiffProfile.error).toContain('Unauthorized: cannot cancel a stream owned by another profile')

    // Legitimate cancellation from window 1 and profile_a -> must succeed
    const cancelLegit = await handlers.get(ARO_AUTH_CHANNELS.gatewayCancelStream)!(
      { sender: senderWindow1 },
      'stream-collision-test',
      'profile_a'
    )

    expect(cancelLegit.ok).toBe(true)

    // Await first stream resolution after abort
    const res = await streamCallPromise
    expect(res.ok).toBe(false)
  })
})
