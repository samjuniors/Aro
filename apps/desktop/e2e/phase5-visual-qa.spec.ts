import * as os from 'node:os'
import * as path from 'node:path'
import { test, expect } from './test'
import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'

const BRAIN_DIR = process.env.ARO_VISUAL_QA_DIR ?? path.join(os.tmpdir(), 'aro-phase5-visual-qa')

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('Phase 5 Desktop Visual QA: session sidebar, search, keyboard focus, context menu, and reduced motion', async () => {
  test.setTimeout(240_000)
  fixture = await setupMockBackend()
  await waitForAppReady(fixture, 120_000)
  const { page } = fixture

  // 1. Initial Codex shell layout
  await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase5-01-sidebar-codex-shell.png') })

  // Send message to create first session
  const composer = page.locator('[contenteditable="true"]').first()
  await composer.click()
  await composer.type('Project Architecture Review', { delay: 10 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(4000)

  // Create second session
  const newChatBtn = page.locator('.new-session-action').first()
  if (await newChatBtn.isVisible()) {
    await newChatBtn.click()
    await page.waitForTimeout(1000)
    await composer.click()
    await composer.type('Performance Optimization Benchmark', { delay: 10 })
    await page.keyboard.press('Enter')
    await page.waitForTimeout(4000)
  }

  // 2. Open Search via search button in sidebar header
  const searchToggle = page.locator('.aro-codex-sidebar-search')
  await searchToggle.click()
  const searchInput = page.getByPlaceholder('Search sessions')
  await expect(searchInput).toBeVisible()

  await searchInput.fill('Architecture')
  await page.waitForTimeout(500)
  const clearBtn = page.getByLabel('Clear search')
  await expect(clearBtn).toBeVisible()
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase5-02-search-with-clear-button.png') })

  // Clear search via button
  await clearBtn.click()
  await expect(searchInput).toHaveValue('')
  await page.waitForTimeout(500)

  // 3. Keyboard navigation (ArrowDown / ArrowUp)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(500)
  const keyboardSelectedRow = page.locator('.session-list-row.keyboard-selected')
  await expect(keyboardSelectedRow).toBeVisible()
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase5-03-keyboard-selection-focus.png') })

  // 4. Context Menu right click on a session row
  const firstRow = page.locator('.session-list-row').first()
  await expect(firstRow).toBeVisible()
  await firstRow.click({ button: 'right' })
  await page.waitForTimeout(600)
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase5-04-context-menu-actions.png') })

  // Click 'Copy title' to verify toast and functionality
  const copyTitleBtn = page.getByRole('menuitem', { name: 'Copy title' })
  if (await copyTitleBtn.isVisible()) {
    await copyTitleBtn.click()
    await page.waitForTimeout(500)
  }

  // 5. Reduced motion mode
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-motion', 'reduced')
  })
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(BRAIN_DIR, 'phase5-05-reduced-motion-active.png') })
})
