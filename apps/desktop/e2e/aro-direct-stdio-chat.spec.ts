/**
 * RELEASE GATE — real direct-stdio renderer/provider chat, with no Hermes
 * compatibility gateway or real API keys. This test is intentionally opt-in:
 * set ARO_DIRECT_STDIO_CHAT_ACCEPTANCE=1 on the Windows acceptance host.
 *
 * Unlike invoking session.create/session.interrupt directly from preload,
 * it submits through the real visible composer and requires a witnessed local
 * mock provider request and a NEW, completed assistant reply in the transcript.
 * Until this passes, do NOT claim direct-stdio chat/streaming parity or flip
 * the default away from hermes-serve.
 */

import type { Page } from '@playwright/test'

import { readMockPrompts, runDesktopChatSmoke, waitForChatReady } from '../../../tests-js/scripts/desktop-chat-smoke'
import { type MockBackendFixture, setupDirectStdioMockProvider, waitForBootFailure } from './fixtures'
import { allowErrorBanners, expect, test } from './test'

let fixture: MockBackendFixture | null = null

const HELD_PROMPT = 'Desktop smoke installed'

const RUNNING_MESSAGE = '[data-slot="aui_thread-viewport"]:visible [data-streaming="true"], ' +
  '[data-slot="aui_thread-viewport"]:visible [data-message-streaming="true"]'

/** Boot with the compatibility gateway forced dead and only the native worker running. */
async function bootNativeOnly(): Promise<MockBackendFixture> {
  fixture = await setupDirectStdioMockProvider({ mockServer: { holdFirstStreamForPrompt: HELD_PROMPT } })
  const { page } = fixture

  await waitForBootFailure(page, 90_000)
  await page.getByTestId('boot-continue-offline').click()
  await expect(page.getByTestId('offline-runtime-banner')).toBeVisible()

  const runtime = await page.evaluate(async () => {
    const bridge = (window as any).hermesDesktop?.aroRuntime
    if (!bridge) throw new Error('Native Aro runtime IPC bridge missing')
    await bridge.setTransportMode('direct-stdio')
    const started = await bridge.start('default')
    const diag = await bridge.diagnostics('default')
    return {
      state: started.state,
      transport: started.transport,
      needsGateway: started.capabilities?.requiresHermesGateway,
      needsHttpServer: started.capabilities?.requiresHttpServer,
      diagnosticState: diag.state
    }
  })
  expect(runtime).toEqual({
    state: 'ready', transport: 'direct-stdio',
    needsGateway: false, needsHttpServer: false,
    diagnosticState: 'ready'
  })

  await page.evaluate(() => {
    window.location.hash = '#/'
  })

  return fixture
}

async function waitForHeld(fx: MockBackendFixture): Promise<void> {
  // The fake model deliberately holds its first stream. This distinguishes
  // a true streamed provider response from a fabricated local UI response.
  await Promise.race([
    fx.mock.waitForHeldStream(),
    new Promise<never>((_, reject) => setTimeout(
      () => reject(new Error('No actual provider streaming request reached the local mock after composer Send')),
      60_000
    ))
  ])
}

async function expectRunning(page: Page): Promise<void> {
  // StreamingMarker (assistant-message.tsx) is a deliberately hidden state
  // flag, so assert it is attached inside the visible viewport, not CSS-visible.
  await expect(page.locator(RUNNING_MESSAGE).first()).toBeAttached({ timeout: 15_000 })
}

test.describe('Aro native renderer chat: no Hermes server (release gate)', () => {
  test.beforeEach(() => {
    allowErrorBanners()
    test.skip(process.env.ARO_DIRECT_STDIO_CHAT_ACCEPTANCE !== '1',
      'Requires explicit Windows native-chat acceptance run; not yet a verified gateway-free feature')
  })

  test.afterEach(async () => {
    fixture?.mock.releaseHeldStream()
    await fixture?.cleanup()
    fixture = null
  })

  test('visible composer sends to local mock model and renders its actual streamed reply', async () => {
    test.setTimeout(180_000)
    const fx = await bootNativeOnly()
    const { page, mock, mockUrl } = fx

    const smokePromise = runDesktopChatSmoke(page, {
      mockUrl, phase: 'installed',
      outDir: test.info().outputPath('native-direct-stdio-chat')
    })

    try {
      await waitForHeld(fx)
      await expectRunning(page)
    } finally {
      // Never leave an LLM mock stream paused when the assertion fails.
      mock.releaseHeldStream()
    }

    const receipt = await smokePromise
    expect(receipt.turnComplete).toBe(true)
    expect(receipt.requestWitness.prompt).toContain(receipt.prompt)
    expect(receipt.transcript.assistant.error).toBe(false)
    expect(receipt.transcript.assistant.streaming).toBe(false)
  })

  test('Stop interrupts a streaming native turn and the same conversation continues', async () => {
    test.setTimeout(240_000)
    const fx = await bootNativeOnly()
    const { page, mock, mockUrl } = fx

    const composer = await waitForChatReady(page)
    await composer.click()
    await composer.pressSequentially(`Stop me ${HELD_PROMPT} ${Date.now()}`)
    await composer.press('Enter')

    await waitForHeld(fx)
    await expectRunning(page)

    // The real Stop control must end the turn while the provider is still mid-stream.
    await page.locator('[data-slot="composer-root"] button[aria-label="Stop"]').click()
    await expect(page.locator(RUNNING_MESSAGE)).toHaveCount(0, { timeout: 30_000 })
    await expect(page.locator('[data-slot="composer-root"] button[aria-label="Stop"]')).toHaveCount(0, { timeout: 30_000 })
    await page.screenshot({ path: test.info().outputPath('native-after-stop.png') })
    mock.releaseHeldStream()

    const promptsBefore = (await readMockPrompts(mockUrl)).length

    // A follow-up turn in the same window proves the session was left usable.
    const receipt = await runDesktopChatSmoke(page, {
      mockUrl, phase: 'installed',
      outDir: test.info().outputPath('native-direct-stdio-after-stop')
    })
    expect(receipt.turnComplete).toBe(true)
    expect(receipt.requestWitness.prompt).toContain(receipt.prompt)
    expect(receipt.transcript.assistant.error).toBe(false)
    expect((await readMockPrompts(mockUrl)).length).toBeGreaterThan(promptsBefore)
  })
})
