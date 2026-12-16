import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

import { expect, type Page, test } from '@playwright/test'

// Screens driven by the fake gateway (e2e/design/fake-gateway.mjs) instead of store seeding, so the
// real boot, readiness and provider requests run end to end against fixtures.
const GATEWAY = 'http://127.0.0.1:3101'
const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

async function open(page: Page, theme: string, configured: boolean, hash = '', sessions = false) {
  await page.request.post(`${GATEWAY}/__state`, { data: { configured, sessions } })
  await page.addInitScript(mode => {
    localStorage.setItem('hermes-desktop-mode-v1', mode)
    // The first-session tour starts by itself on a configured, connected app; keep it out of screenshots.
    localStorage.setItem('aro.desktop.firstSessionTourSeen.v1', 'true')
  }, theme)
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
      .map((v: { id: string; nodes: { target: string[] }[] }) => ({
        id: v.id,
        targets: v.nodes.slice(0, 3).map(n => n.target.join(' '))
      }))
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

  test('Paste an API key opens the key form', async ({ page }) => {
    await page.getByRole('button', { name: /paste an api key/i }).click()
    await expect(page.getByRole('textbox').first()).toBeVisible()
    await expect(page).toHaveScreenshot('api-key-form.png')
    expect(await serious(page)).toEqual([])
  })
})

// Known serious/critical rule ids per screen. Only shrinks: a new id fails.
// model-picker: the popover is a labelled dialog holding the search box and a separate role=menu
// list (aria-required-children fixed). One finding left:
//  - aria-hidden-focus: Radix sets aria-hidden on #root while a modal menu is open and traps focus;
//    axe still reports the focusable nodes behind it. Known Radix noise; confirm with a screen reader.
const AXE_BASELINE: Record<string, string[]> = {
  'model-picker': ['aria-hidden-focus']
}

const CONFIGURED_SCREENS = [
  { name: 'home', hash: '', ready: /what should we build/i },
  { name: 'settings-overview', hash: '#/settings', ready: /manage your workspace/i },
  { name: 'settings-appearance', hash: '#/settings?tab=config:appearance', ready: /appearance/i },
  { name: 'settings-keys', hash: '#/settings?tab=keys', ready: /credentials/i },
  { name: 'settings-providers', hash: '#/settings?tab=providers', ready: /connect an account/i },
  { name: 'settings-connections', hash: '#/settings?tab=connections', ready: /connection mode/i },
  { name: 'settings-models', hash: '#/settings?tab=config:model', ready: /main model/i },
  { name: 'settings-vault', hash: '#/settings?tab=vault', ready: /passwords & logins/i },
  { name: 'settings-billing', hash: '#/settings?tab=billing', ready: /plan & usage/i }
]

for (const screen of CONFIGURED_SCREENS) {
  test.describe(`configured: ${screen.name}`, () => {
    test.beforeEach(async ({ page }, info) => {
      await open(page, info.project.name, true, screen.hash)
      await expect(page.getByText(screen.ready).first()).toBeVisible({ timeout: 60_000 })
      // Overlays and the model list settle after their first requests.
      await page.waitForTimeout(1500)
    })

    test('layout holds', async ({ page }) => {
      await expect(page).toHaveScreenshot(`${screen.name}.png`)
    })

    test('no new serious or critical accessibility violations', async ({ page }) => {
      const fresh = (await serious(page)).filter((v: { id: string }) => !(AXE_BASELINE[screen.name] ?? []).includes(v.id))

      expect(fresh, `new axe violations: ${JSON.stringify(fresh)}`).toEqual([])
    })
  })
}

test.describe('configured: model picker', () => {
  test.beforeEach(async ({ page }, info) => {
    await open(page, info.project.name, true)
    await expect(page.getByText(/what should we build/i).first()).toBeVisible({ timeout: 60_000 })
    // The picker opens on the short list: current, recent and starred models.
    await page.locator('[data-aro-model-control]').first().click()
    await expect(page.getByText('Design Model Mini').first()).toBeVisible()
    await page.waitForTimeout(500)
  })

  test('layout holds', async ({ page }) => {
    await expect(page).toHaveScreenshot('model-picker.png')
  })

  test('no new serious or critical accessibility violations', async ({ page }) => {
    const fresh = (await serious(page)).filter((v: { id: string }) => !(AXE_BASELINE['model-picker'] ?? []).includes(v.id))

    expect(fresh, `new axe violations: ${JSON.stringify(fresh)}`).toEqual([])
  })

  test('searching the short list finds any connected model', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Choose a model' })

    await dialog.getByRole('textbox', { name: 'Search all models' }).fill('reasoner')
    await expect(dialog.getByText('Design Reasoner')).toBeVisible()
    await expect(dialog.getByText('Design Model Mini')).toHaveCount(0)
  })

  test('a dialog holds the search box beside the model menu, and the keyboard drives both', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Choose a model' })
    // The full catalog sits one step past the short list.
    await dialog.getByText('All providers and models').click()
    const search = dialog.getByRole('textbox', { name: 'Search models' })
    const list = dialog.getByRole('menu', { name: 'Models' })

    await expect(list.getByRole('menuitemradio', { name: 'Free' })).toBeVisible()
    await expect(list.getByRole('textbox')).toHaveCount(0)
    await search.focus()
    await page.keyboard.type('mini')
    await page.keyboard.press('ArrowDown')
    await expect(search).toBeFocused()
    await expect(list.locator('[data-kb-active]')).toContainText(/mini/i)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })
})

test.describe('configured: sidebar with sessions', () => {
  test.beforeEach(async ({ page }, info) => {
    await open(page, info.project.name, true, '', true)
    await expect(page.getByText('Fix flaky upload test').first()).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(1500)
  })

  test('layout holds', async ({ page }) => {
    await expect(page).toHaveScreenshot('sidebar-sessions.png')
  })

  test('no new serious or critical accessibility violations', async ({ page }) => {
    const fresh = (await serious(page)).filter((v: { id: string }) => !(AXE_BASELINE['sidebar-sessions'] ?? []).includes(v.id))

    expect(fresh, `new axe violations: ${JSON.stringify(fresh)}`).toEqual([])
  })

  test('opening a session from the sidebar routes to it', async ({ page }) => {
    await page.getByText('Draft release notes').first().click()
    await expect(page).toHaveURL(/design-s3/)
  })
})
