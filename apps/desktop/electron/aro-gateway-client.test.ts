/**
 * Tests for electron/aro-gateway-client.ts
 */

import { describe, expect, it } from 'vitest'

import {
  assertTrustedAroGatewayOrigin,
  callGatewayAi,
  checkGatewayReady,
  getGatewayMe,
  getGatewayUsage
} from './aro-gateway-client'

describe('aro-gateway-client', () => {
  it('pins the HTTPS gateway origin and rejects redirect-capable URL tricks', () => {
    const pinned = 'https://aro-cloud-gateway.example.workers.dev'
    expect(assertTrustedAroGatewayOrigin(pinned, pinned)).toBe(pinned)
    expect(assertTrustedAroGatewayOrigin(pinned + '/', pinned)).toBe(pinned)
    for (const untrusted of [
      'https://attacker.example',
      'http://aro-cloud-gateway.example.workers.dev',
      'https://aro-cloud-gateway.example.workers.dev@attacker.example',
      pinned + '/api',
      pinned + '/?target=evil',
      pinned + '/#fragment',
      'https://user:password@aro-cloud-gateway.example.workers.dev'
    ]) {
      expect(() => assertTrustedAroGatewayOrigin(untrusted, pinned)).toThrow()
    }
    expect(() => assertTrustedAroGatewayOrigin(pinned, undefined)).toThrow(/not configured/i)
  })

  it('checks gateway readiness', async () => {
    const fakeFetcher: any = async (url: string) => {
      expect(url).toBe('https://gateway.aro.dev/ready')
      return {
        ok: true,
        json: async () => ({ service: 'aro-cloud-gateway', status: 'ready', ai: true })
      }
    }

    const res = await checkGatewayReady('https://gateway.aro.dev', fakeFetcher)
    expect(res.ok).toBe(true)
    expect(res.status).toBe('ready')
    expect(res.ai).toBe(true)
  })

  it('fetches /v1/me with bearer token', async () => {
    let capturedAuth = ''
    const fakeFetcher: any = async (url: string, opts: any) => {
      expect(url).toBe('https://gateway.aro.dev/v1/me')
      capturedAuth = opts.headers.Authorization
      return {
        ok: true,
        json: async () => ({ subject: 'uid_123', mode: 'bring_your_own_key', managed_billing: false })
      }
    }

    const me = await getGatewayMe('https://gateway.aro.dev', 'my_id_token', fakeFetcher)
    expect(capturedAuth).toBe('Bearer my_id_token')
    expect(me.subject).toBe('uid_123')
    expect(me.mode).toBe('bring_your_own_key')
    expect(me.managed_billing).toBe(false)
  })

  it('fetches usage quotas', async () => {
    const fakeFetcher: any = async () => ({
      ok: true,
      json: async () => ({
        day_utc: '2026-11-21',
        requests: { used: 5, limit: 100 },
        ai: { used: 2, limit: 30 }
      })
    })

    const usage = await getGatewayUsage('https://gateway.aro.dev', 'token_1', fakeFetcher)
    expect(usage.day_utc).toBe('2026-11-21')
    expect(usage.requests.used).toBe(5)
    expect(usage.ai.used).toBe(2)
  })

  it('forwards BYOK AI request with proper headers', async () => {
    let capturedHeaders: any = null
    const fakeFetcher: any = async (url: string, opts: any) => {
      expect(url).toBe('https://gateway.aro.dev/v1/ai/openai/chat/completions')
      capturedHeaders = opts.headers
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ choices: [{ message: { content: 'hello' } }] })
      }
    }

    const res = await callGatewayAi(
      'https://gateway.aro.dev',
      'test_id_token',
      'sk-test-provider-key',
      '/v1/ai/openai/chat/completions',
      { model: 'gpt-4o', messages: [{ role: 'user', content: 'hi' }] },
      fakeFetcher
    )

    expect(res.ok).toBe(true)
    expect(capturedHeaders['Authorization']).toBe('Bearer test_id_token')
    expect(capturedHeaders['X-Aro-Provider-Key']).toBe('sk-test-provider-key')
  })

  it('rejects unauthorized AI routes', async () => {
    await expect(
      callGatewayAi(
        'https://gateway.aro.dev',
        'token',
        'key',
        '/v1/ai/unknown/route',
        { model: 'm' }
      )
    ).rejects.toThrow(/not an authorized AI route/i)
  })
})
