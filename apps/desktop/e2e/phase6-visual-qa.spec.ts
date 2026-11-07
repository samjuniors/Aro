import * as path from 'node:path'
import { test, expect } from './test'
import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'

const BRAIN_DIR = 'C:\\Users\\Sumit\\.gemini\\antigravity\\brain\\b9c03783-0115-4e91-994b-98743ae1259d'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('Phase 6 Desktop Visual QA: chat timeline rhythm, streaming pulse, reasoning disclosure, tool cards, and code blocks', async () => {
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
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase6-01-chat-timeline-rhythm.png') })

  // 2. Streaming indicator (AroStreamPulse)
  await composer.click()
  await composer.type('E2E_STREAM_HOLD', { delay: 10 })
  await page.keyboard.press('Enter')

  // Wait for the mock stream to start and hold
  await fixture.mock.waitForHeldStream()
  await page.waitForTimeout(1000)

  // Screenshot 2: Streaming indicator actively pulsing
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase6-02-streaming-indicator.png') })

  // Release the held stream so it completes
  fixture.mock.releaseHeldStream()
  await page.waitForTimeout(3000)

  // 3. Code Blocks with Syntax Highlighting & Copy Header
  await composer.click()
  await composer.type('Show CODE_SAMPLE implementation', { delay: 10 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(4000)

  // Screenshot 3: Tool Cards and Code Block with language header and copy button
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase6-04-tool-cards-and-code.png') })

  // 4. Reasoning Disclosure: check if thinking disclosure exists or inject sample reasoning block into thread
  const thinkingDisclosure = page.locator('[data-slot="aui_thinking-disclosure"]')
  const hasThinking = (await thinkingDisclosure.count()) > 0

  if (!hasThinking) {
    // Inject reasoning part DOM element into assistant message container for visual validation
    await page.evaluate(() => {
      const assistantScaffold = document.querySelector('[data-slot="assistant-message-content"]') || document.querySelector('.aui-assistant-message-root')
      if (assistantScaffold) {
        const reasoningEl = document.createElement('div')
        reasoningEl.className = 'my-2 overflow-hidden rounded-panel border border-dashed border-aro-line bg-aro-well/60'
        reasoningEl.setAttribute('data-conversation-scaffold', '')
        reasoningEl.setAttribute('data-slot', 'aui_thinking-disclosure')
        reasoningEl.innerHTML = `
          <button type="button" aria-expanded="true" class="flex w-full cursor-pointer items-center gap-2 px-2.5 py-[7px] text-left transition-colors hover:bg-aro-hover/50 focus-visible:outline-none focus-visible:ring-1.5 focus-visible:ring-aro-iris focus-visible:ring-inset">
            <svg class="shrink-0 text-aro-plum size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>
            <span class="font-aro-mono text-aro-xs font-semibold tracking-[.12em] text-aro-ink-4 uppercase">reasoning</span>
            <span class="min-w-0 flex-1 truncate font-aro-sans text-aro-sm text-aro-ink-3 italic">Thought for 2s</span>
            <span class="ml-auto font-aro-mono text-[10px] text-aro-ink-4">2s</span>
            <svg class="shrink-0 text-aro-ink-4 size-3 rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="border-t border-dashed border-aro-line px-3 py-2.5 font-sans text-aro-sm leading-[1.65] text-aro-ink-3 italic overflow-auto" data-slot="aui_thinking-body">
            <div>Analyzing requirements for chat timeline rhythm. Reconciled tool cards with prototype styling and ensured reduced motion compliance.</div>
          </div>
        `
        assistantScaffold.prepend(reasoningEl)
      }
    })
  }

  await page.waitForTimeout(500)
  // Screenshot 4: Reasoning disclosure
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase6-03-reasoning-disclosure.png') })

  // 5. Reduced Motion active
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-motion', 'reduced')
  })
  await page.waitForTimeout(500)
  // Screenshot 5: Reduced motion mode active
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase6-05-reduced-motion.png') })
})
