/**
 * ADR-0032 step 4 — a real agent turn routed through the OLYQA Cloud Gateway, with the Hermes
 * compatibility gateway forced dead. Opt-in like the other native release gates:
 * ARO_DIRECT_STDIO_CHAT_ACCEPTANCE=1.
 *
 * The gateway is the real Worker handler served locally over HTTPS (aro-cloud-gateway.ts); its
 * upstream is the local mock provider. The profile selects `provider: aro-cloud`; the signed-in
 * session is written to the sandbox account store encrypted by Electron's own safeStorage, exactly
 * where a real sign-in would put it. Nothing is deployed and no paid call is made.
 */

import fs from 'node:fs'
import path from 'node:path'

import type { Page } from '@playwright/test'

import { readMockPrompts, runDesktopChatSmoke } from '../../../tests-js/scripts/desktop-chat-smoke'
import { type LocalAroGateway, startLocalAroGateway } from './aro-cloud-gateway'
import { type MockBackendFixture, setupDirectStdioMockProvider, waitForBootFailure } from './fixtures'
import { allowErrorBanners, expect, test } from './test'

let fixture: MockBackendFixture | null = null
let gateway: LocalAroGateway | null = null
let workDir = ''

const USER_KEY = 'e2e-user-own-provider-key'

async function enterNativeMode(page: Page): Promise<void> {
  await page.evaluate(() => localStorage.setItem('aro.desktop.firstSessionTourSeen.v1', 'true'))
  await waitForBootFailure(page, 90_000)
  await page.getByTestId('boot-continue-offline').click()
  const state = await page.evaluate(async () => {
    const bridge = (window as any).hermesDesktop.aroRuntime
    await bridge.setTransportMode('direct-stdio')
    return (await bridge.start('default')).state
  })
  expect(state).toBe('ready')
  await page.evaluate(() => { window.location.hash = '#/' })
}

/** Store a signed-in session the way a real sign-in does: OS-encrypted in main, in userData. */
async function signIn(fx: MockBackendFixture, idToken: string): Promise<void> {
  const session = {
    uid: 'e2e-user', email: 'e2e@aro.invalid', displayName: 'E2E', idToken,
    refreshToken: 'e2e-refresh-unused', expiresAt: Date.now() + 3_600_000, projectId: 'aro-e2e'
  }
  const encrypted = await fx.app.evaluate(({ safeStorage }, plaintext) => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('safeStorage unavailable')
    return safeStorage.encryptString(plaintext).toString('base64')
  }, JSON.stringify(session))
  fs.writeFileSync(path.join(fx.sandbox.userDataDir, 'aro-accounts.json'),
    JSON.stringify({ default: { encoding: 'safeStorage', value: encrypted } }, null, 2))
}

test.describe('OLYQA Cloud Gateway routing (ADR-0032)', () => {
  test.beforeEach(({}, testInfo) => {
    allowErrorBanners()
    test.skip(process.env.ARO_DIRECT_STDIO_CHAT_ACCEPTANCE !== '1', 'Opt-in native release gate')
    fs.mkdirSync(testInfo.outputDir, { recursive: true })
    workDir = fs.mkdtempSync(path.join(testInfo.outputDir, 'gw-'))
  })

  test.afterEach(async () => {
    await fixture?.cleanup()
    await gateway?.close()
    fixture = null
    gateway = null
  })

  test('a signed-in profile sends its model calls through the gateway with its own key', async () => {
    test.setTimeout(240_000)
    gateway = await startLocalAroGateway(workDir)
    const base = `${gateway.origin}/v1/ai/openai`
    fixture = await setupDirectStdioMockProvider({
      extraAppEnv: { ARO_CLOUD_GATEWAY_URL: gateway.origin },
      // The provider's own TLS trust for this endpoint (ssl_ca_cert), not a global CA change.
      extraConfig: [
        'model:',
        '  default: mock-model',
        '  provider: aro-cloud',
        `  base_url: ${base}`,
        '  context_length: 64000',
        'custom_providers:',
        '  - name: aro-cloud-e2e-tls',
        `    base_url: ${base}`,
        `    ssl_ca_cert: ${JSON.stringify(gateway.certPath)}`
      ].join('\n'),
      prepareHome: home => fs.appendFileSync(path.join(home, '.env'), `\nOPENAI_API_KEY=${USER_KEY}\n`)
    })
    gateway.setUpstream(fixture.mockUrl)
    const idToken = await gateway.signIdToken()
    await signIn(fixture, idToken)
    await enterNativeMode(fixture.page)

    const receipt = await runDesktopChatSmoke(fixture.page, {
      mockUrl: fixture.mockUrl, phase: 'installed', outDir: test.info().outputPath('via-gateway')
    })
    expect(receipt.turnComplete).toBe(true)
    expect(receipt.transcript.assistant.error).toBe(false)
    expect((await readMockPrompts(fixture.mockUrl)).some(p => p.includes(receipt.prompt))).toBe(true)

    const aiCalls = gateway.received.filter(r => r.path === '/v1/ai/openai/chat/completions')
    expect(aiCalls.length, 'the model call went through the gateway').toBeGreaterThan(0)
    for (const call of aiCalls) {
      expect(call.authorization, 'the signed-in ID token, nothing else').toBe(`Bearer ${idToken}`)
      expect(call.providerKey, 'the profile’s own provider key').toBe(USER_KEY)
    }
    expect(gateway.upstream.every(u => u.authorization === `Bearer ${USER_KEY}`),
      'the provider sees only the user key, never the ID token').toBe(true)
    expect(gateway.aiCallsUsed()).toBe(aiCalls.length)
  })

  test('a signed-out profile fails visibly and never reaches the provider', async () => {
    test.setTimeout(240_000)
    gateway = await startLocalAroGateway(workDir)
    const base = `${gateway.origin}/v1/ai/openai`
    fixture = await setupDirectStdioMockProvider({
      extraAppEnv: { ARO_CLOUD_GATEWAY_URL: gateway.origin },
      extraConfig: [
        'model:', '  default: mock-model', '  provider: aro-cloud', `  base_url: ${base}`, '  context_length: 64000',
        'custom_providers:', '  - name: aro-cloud-e2e-tls', `    base_url: ${base}`,
        `    ssl_ca_cert: ${JSON.stringify(gateway.certPath)}`
      ].join('\n'),
      prepareHome: home => fs.appendFileSync(path.join(home, '.env'), `\nOPENAI_API_KEY=${USER_KEY}\n`)
    })
    gateway.setUpstream(fixture.mockUrl)
    await enterNativeMode(fixture.page)

    const before = (await readMockPrompts(fixture.mockUrl)).length
    await expect(runDesktopChatSmoke(fixture.page, {
      mockUrl: fixture.mockUrl, phase: 'installed', outDir: test.info().outputPath('signed-out')
    })).rejects.toThrow()

    expect(gateway.received.some(r => r.path.startsWith('/v1/ai/')), 'the request did go to the gateway').toBe(true)
    expect(gateway.received.every(r => r.providerKey === null), 'no provider key without a sign-in').toBe(true)
    expect(gateway.upstream).toHaveLength(0)
    expect((await readMockPrompts(fixture.mockUrl)).length).toBe(before)
    // The card names the real cause and fix: the OLYQA Cloud sign-in, not the provider key.
    await expect(fixture.page.getByText('Sign in to OLYQA Cloud to use this model')).toBeVisible({ timeout: 30_000 })
    await expect(fixture.page.getByRole('link', { name: 'Sign in to OLYQA Cloud' })
      .or(fixture.page.getByRole('button', { name: 'Sign in to OLYQA Cloud' }))).toBeVisible()
    await expect(fixture.page.getByText(/rejected your API key/i)).toHaveCount(0)
    await fixture.page.screenshot({ path: test.info().outputPath('signed-out.png') })
  })
})
