/**
 * Tests for electron/aro-auth-ipc.ts
 */

import { describe, expect, it } from 'vitest'

import { ARO_AUTH_CHANNELS, registerAroAuthIpc } from './aro-auth-ipc'
import type { AroAccountStoreIo } from './aro-account-store'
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

    expect(handlers.size).toBe(Object.keys(ARO_AUTH_CHANNELS).length)
    expect(handlers.has(ARO_AUTH_CHANNELS.login)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.getSession)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.logout)).toBe(true)
    expect(handlers.has(ARO_AUTH_CHANNELS.gatewayUsage)).toBe(true)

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
    io.writeStoreText(JSON.stringify({
      default: io.encrypt(JSON.stringify(session))
    }))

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
      ipcMain, openExternal: async () => {}, storeIo: io,
      trustedGatewayUrl: 'https://aro-cloud.example.workers.dev',
      fetcher: (async () => {
        networkCalls++
        return Response.json({ subject: 'pinned-user', mode: 'bring_your_own_key', managed_billing: false })
      }) as typeof fetch
    })
    const malicious = 'https://attacker.example'
    const me = await handlers.get(ARO_AUTH_CHANNELS.gatewayMe)!({}, malicious, 'default')
    expect(me.ok).toBe(false)
    const ai = await handlers.get(ARO_AUTH_CHANNELS.gatewayCallAi)!({}, {
      gatewayUrl: malicious,
      route: '/v1/ai/openai/chat/completions',
      providerKey: 'private-provider-key',
      body: { model: 'some-model' }
    })
    expect(ai.ok).toBe(false)
    const ready = await handlers.get(ARO_AUTH_CHANNELS.gatewayReady)!({}, malicious)
    expect(ready.ok).toBe(false)
    expect(networkCalls).toBe(0)

    const trusted = await handlers.get(ARO_AUTH_CHANNELS.gatewayMe)!({}, 'https://aro-cloud.example.workers.dev', 'default')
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
      openExternal: async () => { browserOpens++ },
      storeIo: io,
      defaultConfig: { projectId: 'aro1-e35ac', authDomain: 'aro1-e35ac.firebaseapp.com' }
    })
    const res = await handlers.get(ARO_AUTH_CHANNELS.login)!({}, { projectId: 'attacker-project' }, 'default')
    expect(res.ok).toBe(false)
    expect(browserOpens).toBe(0)
  })
})
