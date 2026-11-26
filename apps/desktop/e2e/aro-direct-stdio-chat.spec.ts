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

import { runDesktopChatSmoke } from '../../../tests-js/scripts/desktop-chat-smoke'
import { type MockBackendFixture, setupDirectStdioMockProvider, waitForBootFailure } from './fixtures'
import { allowErrorBanners, expect, test } from './test'

let fixture: MockBackendFixture | null = null

test.describe('Aro native renderer chat: no Hermes server (release gate)', () => {
  test.beforeEach(() => {
    allowErrorBanners()
  })

  test.afterEach(async () => {
    await fixture?.cleanup()
    fixture = null
  })

  test('visible composer sends to local mock model and renders its actual streamed reply', async () => {
    test.skip(process.env.ARO_DIRECT_STDIO_CHAT_ACCEPTANCE !== '1',
      'Requires explicit Windows native-chat acceptance run; not yet a verified gateway-free feature')

    fixture = await setupDirectStdioMockProvider({
      mockServer: { holdFirstStreamForPrompt: 'Desktop smoke installed' }
    })
    const { page, mock, mockUrl } = fixture

    // Force compatibility gateway boot to fail; keep only native worker.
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

    const smokePromise = runDesktopChatSmoke(page, {
      mockUrl, phase: 'installed',
      outDir: test.info().outputPath('native-direct-stdio-chat')
    })

    try {
      // The fake model deliberately holds its first stream. This distinguishes
      // a true streamed provider response from a fabricated local UI response.
      await Promise.race([
        mock.waitForHeldStream(),
        new Promise<never>((_, reject) => setTimeout(
          () => reject(new Error('No actual provider streaming request reached the local mock after composer Send')),
          60_000
        ))
      ])

      // The first stream chunk should be rendered in the real thread before
      // completion; on failure, the smoke helper records renderer diagnostics.
      await expect(page.locator('[data-slot="aui_thread-viewport"]:visible [data-streaming="true"], ' +
        '[data-slot="aui_thread-viewport"]:visible [data-message-streaming="true"]')).toBeVisible({ timeout: 15_000 })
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
})
