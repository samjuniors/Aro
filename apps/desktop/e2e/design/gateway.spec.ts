import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

import { expect, type Page, test } from '@playwright/test'

// Screens driven by the fake gateway (e2e/design/fake-gateway.mjs) instead of store seeding, so the
// real boot, readiness and provider requests run end to end against fixtures.
const GATEWAY = 'http://127.0.0.1:3101'
const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

async function open(page: Page, theme: string, configured: boolean, hash = '') {
  await page.request.post(`${GATEWAY}/__state`, { data: { configured } })
  await page.addInitScript(mode => localStorage.setItem('hermes-desktop-mode-v1', mode), theme)
  await page.goto(`/?gateway=3101${hash}`)
}

async function serious(page: Page) {
  await page.evaluate(AXE_SOURCE)

  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const run = await window.axe.run(
      { exclude: ['[role="menubar"]'], include: [document] },
      { runOnly: ['wcag2a', 'wcag2aa'] }
    )

    return run.violations
      .filter((v: { impact: string }) => v.impact === 'serious' || v.impact === 'critical')
      .map((v: { id: string; nodes: { target: string[] }[] }) => ({ id: v.id, targets: v.nodes.slice(0, 3).map(n => n.target.join(' ')) }))
  })
}

test.describe('first-run welcome (provider not configured)', () => {
  test.beforeEach(async ({ page }, info) => {
    await open(page, info.project.name, false)
    await expect(page.getByRole('heading', { name: /welcome to aro/i })).toBeVisible({ timeout: 60_000 })
  })

  test('layout holds', async ({ page }) => {
    await expect(page).toHaveScreenshot('welcome.png')
  })

  test('no serious or critical accessibility violations', async ({ page }) => {
    expect(await serious(page)).toEqual([])
  })

  test('Add API Key opens the key form', async ({ page }) => {
    await page.getByRole('button', { name: /add api key/i }).click()
    await expect(page.getByRole('textbox').first()).toBeVisible()
    await expect(page).toHaveScreenshot('api-key-form.png')
    expect(await serious(page)).toEqual([])
  })
})
