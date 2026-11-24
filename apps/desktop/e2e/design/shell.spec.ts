import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

import { expect, type Page, test } from '@playwright/test'

const requireFromHere = createRequire(import.meta.url)
const AXE_SOURCE = readFileSync(requireFromHere.resolve('axe-core/axe.min.js'), 'utf8')

/** Seeded session behind the boot-failure card; "Continue offline" opens the shell. */
async function openShell(page: Page, theme: string, query: string) {
  // `system` follows the project's colorScheme; the mode key is the app's own.
  await page.addInitScript(mode => localStorage.setItem('hermes-desktop-mode-v1', mode), theme)
  await page.goto(`/?${query}`)
  await page.getByRole('button', { name: /continue offline/i }).click({ timeout: 60_000 })
  await expect(page.locator("[data-slot='composer-root']")).toBeVisible({ timeout: 60_000 })
  // Let the boot hook's late failure and the toast settle before measuring.
  await page.waitForTimeout(1500)
}

async function seriousViolations(page: Page) {
  await page.evaluate(AXE_SOURCE)

  const results = await page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const run = await window.axe.run(
      // The application menu bar is translucent chrome meant to sit over the OS material;
      // in plain Chromium its backdrop is the bare canvas, so axe measures a gray that
      // never exists in the app (dark: #a5adb5 on #56575a, 3.18). Exclusions go in the context.
      { exclude: ['[role="menubar"]'], include: [document] },
      { runOnly: ['wcag2a', 'wcag2aa'] }
    )

    return run.violations
      .filter((v: { impact: string }) => v.impact === 'serious' || v.impact === 'critical')
      .map((v: { id: string; nodes: { html: string; target: string[]; any: { data?: { contrastRatio?: number; fgColor?: string; bgColor?: string } }[] }[] }) => ({
        id: v.id,
        nodes: v.nodes.length,
        targets: v.nodes.slice(0, 4).map(n => {
          const d = n.any[0]?.data

          return `${n.target.join(' ')} ${n.html.slice(0, 160)}${d ? ` (${d.fgColor} on ${d.bgColor}, ${d.contrastRatio})` : ''}`
        })
      }))
  })

  return results as { id: string; nodes: number; targets: string[] }[]
}

// Known serious/critical rule ids per screen. Only shrinks: a new id fails.
// Known serious/critical rule ids per screen (none today).
const AXE_BASELINE: Record<string, string[]> = {}

test.describe('seeded session with a pending approval', () => {
  test.beforeEach(async ({ page }, info) => {
    await openShell(page, info.project.name, 'seed=1&approval=1')
  })

  test('layout holds (docked summary, approval, banner, composer)', async ({ page }) => {
    await expect(page).toHaveScreenshot('session-approval.png', {
      // Seeded timestamps use "now".
      mask: [page.locator('text=/\\d{1,2}:\\d{2}\\s?[AP]M/')]
    })
  })

  test('no new serious or critical accessibility violations', async ({ page }, info) => {
    const found = await seriousViolations(page)
    const allowed = AXE_BASELINE['session-approval'] ?? []
    const fresh = found.filter(v => !allowed.includes(v.id))

    info.annotations.push({ type: 'axe', description: JSON.stringify(found) })
    expect(fresh, `new axe violations: ${JSON.stringify(fresh)}`).toEqual([])
  })
})
