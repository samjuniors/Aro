import { test, expect } from './test'
import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('Phase 6 Desktop Visual QA: chat timeline rhythm, streaming pulse, code blocks, and reduced motion', async ({}, testInfo) => {
  test.setTimeout(240_000)

  // Configure mock server with holdFirstStreamForPrompt and rich markdown code replies
  fixture = await setupMockBackend({
    mockServer: {
      holdFirstStreamForPrompt: 'E2E_STREAM_HOLD',
      replyForPrompt: (prompt: string) => {
        if (prompt.includes('E2E_STREAM_HOLD')) {
          return 'I am streaming the response now with live token delivery...'
        }
        if (prompt.includes('CODE_SAMPLE')) {
          return `Here is the TypeScript implementation for the message bus:

\`\`\`typescript
interface EventPayload<T = unknown> {
  topic: string;
  data: T;
  timestamp: number;
}

export class EventBus {
  private handlers = new Map<string, Function[]>();

  publish<T>(topic: string, data: T): void {
    const list = this.handlers.get(topic) ?? [];
    list.forEach(fn => fn({ topic, data, timestamp: Date.now() }));
  }
}
\`\`\`

The implementation adheres to our type-safe event routing principles.`
        }
        return 'Analyzing the project architecture and reviewing system performance characteristics across client and backend modules.'
      }
    }
  })

  await waitForAppReady(fixture, 120_000)
  const { page } = fixture

  // 1. Initial Chat Timeline Rhythm in Codex shell
  await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
  
  const composer = page.locator('[contenteditable="true"]').first()
  await expect(composer).toBeVisible()
  await composer.click()
  await composer.type('Architecture and Timeline Review', { delay: 10 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(4000)

  // Screenshot 1: Chat timeline rhythm (user turn + assistant response in Codex shell)
  await page.screenshot({ path: testInfo.outputPath('phase6-01-chat-timeline-rhythm.png') })

  // 2. Streaming indicator (AroStreamPulse)
  await composer.click()
  await composer.type('E2E_STREAM_HOLD', { delay: 10 })
  await page.keyboard.press('Enter')

  // Wait for the mock stream to start and hold
  await fixture.mock.waitForHeldStream()
  await page.waitForTimeout(1000)

  // Screenshot 2: Streaming indicator actively pulsing
  await page.screenshot({ path: testInfo.outputPath('phase6-02-streaming-indicator.png') })

  // Release the held stream so it completes
  fixture.mock.releaseHeldStream()
  await page.waitForTimeout(3000)

  // 3. Code Blocks with Syntax Highlighting & Copy Header
  await composer.click()
  await composer.type('Show CODE_SAMPLE implementation', { delay: 10 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(4000)

  // Screenshot 3: Tool Cards and Code Block with language header and copy button
  await page.screenshot({ path: testInfo.outputPath('phase6-04-tool-cards-and-code.png') })

  // 4. Reasoning disclosure: only capture an actual rendered React component.
  // The text-only mock backend does not guarantee a reasoning event; never
  // inject a lookalike DOM element and report it as product evidence.
  const thinkingDisclosure = page.locator('[data-slot="aui_thinking-disclosure"]')
  if ((await thinkingDisclosure.count()) > 0) {
    await expect(thinkingDisclosure.first()).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('phase6-03-reasoning-disclosure.png') })
  } else {
    await testInfo.attach('reasoning-not-covered', {
      body: 'This text-only mock run emitted no reasoning part. Real reasoning disclosure behavior must be covered by a fixture emitting reasoning events and validated separately.',
      contentType: 'text/plain'
    })
  }

  // 5. Reduced Motion active
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-motion', 'reduced')
  })
  await page.waitForTimeout(500)
  // Screenshot 5: Reduced motion mode active
  await page.screenshot({ path: testInfo.outputPath('phase6-05-reduced-motion.png') })
})
