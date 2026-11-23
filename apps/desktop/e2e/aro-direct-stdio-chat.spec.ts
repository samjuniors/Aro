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

import fs from 'node:fs'
import path from 'node:path'

import type { Page } from '@playwright/test'

import { readMockPrompts, runDesktopChatSmoke, waitForChatReady } from '../../../tests-js/scripts/desktop-chat-smoke'
import {
  buildAppEnv,
  DIRECT_STDIO_APP_ENV,
  launchDesktop,
  type MockBackendFixture,
  setupDirectStdioMockProvider,
  waitForBootFailure
} from './fixtures'
import { allowErrorBanners, expect, test } from './test'

let fixture: MockBackendFixture | null = null

const HELD_PROMPT = 'Desktop smoke installed'

const RUNNING_MESSAGE = '[data-slot="aui_thread-viewport"]:visible [data-streaming="true"], ' +
  '[data-slot="aui_thread-viewport"]:visible [data-message-streaming="true"]'

/** Boot with the compatibility gateway forced dead and only the native worker running. */
async function bootNativeOnly(extraConfig?: string): Promise<MockBackendFixture> {
  fixture = await setupDirectStdioMockProvider({ mockServer: { holdFirstStreamForPrompt: HELD_PROMPT }, extraConfig })
  await enterNativeMode(fixture.page)

  return fixture
}

async function enterNativeMode(page: Page): Promise<void> {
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
}

async function sendFromComposer(page: Page, text: string): Promise<void> {
  const composer = await waitForChatReady(page)
  await composer.click()
  await composer.pressSequentially(text)
  await composer.press('Enter')
}

const viewport = (page: Page) => page.locator('[data-slot="aui_thread-viewport"]:visible').first()

/** Have the mock model call the real terminal tool on a sandbox directory, gated by manual approval. */
function gatedDelete(victim: string): string {
  const command = `rm -rf -- ${JSON.stringify(victim.split(path.sep).join('/'))}`
  return `E2E_CALL(terminal)[${JSON.stringify({ command })}]`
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

  test('manual approval gates a native tool call: deny never runs it, approve runs it once', async () => {
    test.setTimeout(300_000)
    const fx = await bootNativeOnly('approvals:\n  mode: "manual"\n')
    const { page, sandbox } = fx
    const approvalRun = page.locator('[data-approval-run]').filter({ visible: true })
    const approvalDeny = page.locator('[data-approval-deny]').filter({ visible: true })

    const denied = path.join(sandbox.root, 'victim-deny')
    fs.mkdirSync(denied)
    await sendFromComposer(page, gatedDelete(denied))
    await expect(approvalDeny).toHaveCount(1, { timeout: 120_000 })
    expect(fs.existsSync(denied), 'gated command must not run before a decision').toBe(true)
    await page.screenshot({ path: test.info().outputPath('native-approval-card.png') })
    await approvalDeny.click()
    // The denial reaches the model as the tool result and the turn completes.
    await expect(viewport(page)).toContainText('E2E_CALL_RESULT', { timeout: 120_000 })
    await expect(approvalDeny).toHaveCount(0)
    expect(fs.existsSync(denied), 'denied command never ran').toBe(true)

    // E2E_CALL only issues a tool call when the history holds no tool result
    // yet, so the second decision runs in a fresh native session.
    await page.getByRole('button', { name: 'New chat' }).first().click()
    await expect(viewport(page)).not.toContainText('E2E_CALL_RESULT', { timeout: 30_000 })

    const approved = path.join(sandbox.root, 'victim-run')
    fs.mkdirSync(approved)
    await sendFromComposer(page, gatedDelete(approved))
    await expect(approvalRun).toHaveCount(1, { timeout: 120_000 })
    expect(fs.existsSync(approved), 'gated command must not run before approval').toBe(true)
    await approvalRun.click()
    await expect(approvalRun).toHaveCount(0)
    await expect(viewport(page)).toContainText('E2E_CALL_RESULT', { timeout: 120_000 })
    // Read the result only once the turn has finished streaming.
    await expect(page.locator('[data-slot="composer-root"] button[aria-label="Stop"]')).toHaveCount(0, { timeout: 60_000 })
    await expect(page.locator(RUNNING_MESSAGE)).toHaveCount(0, { timeout: 60_000 })
    const approvedResult = await viewport(page).innerText()
    // The authorization contract: approval releases the call to execution.
    expect(approvedResult).not.toContain('Command denied by user')
    // The side effect needs the bash Hermes requires (Git for Windows). A host
    // without it reports that honestly; then only the authorization is proven.
    if (!approvedResult.includes('No shell found')) {
      await expect.poll(() => fs.existsSync(approved), { timeout: 60_000, message: 'approved command ran' }).toBe(false)
    } else {
      test.info().annotations.push({ type: 'host-limit', description: 'No bash on host: approved side effect not observable' })
    }
    await page.screenshot({ path: test.info().outputPath('native-approval-done.png') })
  })

  test('a native conversation survives an app restart and continues in the same session', async () => {
    test.setTimeout(300_000)
    const fx = await bootNativeOnly()
    const { mock, mockUrl, sandbox } = fx
    mock.releaseHeldStream()

    const first = await runDesktopChatSmoke(fx.page, {
      mockUrl, phase: 'installed', outDir: test.info().outputPath('native-before-restart')
    })
    expect(first.turnComplete).toBe(true)
    const sessionHash = await fx.page.evaluate(() => window.location.hash)
    expect(sessionHash, 'the completed turn must live under a session route').not.toBe('#/')

    // Real restart: close Electron (worker exits with it), relaunch on the same disposable profile.
    await fx.app.close()
    const relaunched = await launchDesktop(buildAppEnv(sandbox, DIRECT_STDIO_APP_ENV))
    const closeOriginal = fx.cleanup
    fx.cleanup = async () => {
      await relaunched.app.close().catch(() => undefined)
      await closeOriginal()
    }
    const page = relaunched.page
    await enterNativeMode(page)
    await page.evaluate(hash => {
      window.location.hash = hash
    }, sessionHash)

    await expect(viewport(page)).toContainText(first.prompt, { timeout: 60_000 })
    await expect(viewport(page)).toContainText(first.transcript.assistant.text.slice(0, 40), { timeout: 60_000 })
    await page.screenshot({ path: test.info().outputPath('native-after-restart.png') })

    const second = await runDesktopChatSmoke(page, {
      mockUrl, phase: 'installed', outDir: test.info().outputPath('native-after-restart')
    })
    expect(second.turnComplete).toBe(true)
    expect(second.transcript.assistant.error).toBe(false)
    expect(await page.evaluate(() => window.location.hash), 'follow-up stays in the resumed session').toBe(sessionHash)
    await expect(viewport(page)).toContainText(first.prompt)
  })
})
