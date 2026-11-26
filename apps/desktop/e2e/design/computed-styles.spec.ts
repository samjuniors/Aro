import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

// A refactor safety net, not a lane check: dumps the computed style of every element on each screen
// to COMPUTED_OUT, so a CSS restructure (e.g. @layer) can be proven neutral by diffing two dumps:
//
//   COMPUTED_OUT=tmp/before npx playwright test -c playwright.design.config.ts computed-styles
//   ...change the CSS...
//   COMPUTED_OUT=tmp/after  npx playwright test -c playwright.design.config.ts computed-styles
//   node e2e/design/diff-computed.mjs tmp/before tmp/after
const OUT = process.env.COMPUTED_OUT
const GATEWAY = 'http://127.0.0.1:3101'

const PROPS = [
  'align-items', 'animation-name', 'background-color', 'background-image', 'border-bottom-color', 'border-bottom-width',
  'border-radius', 'border-top-color', 'border-top-width', 'bottom', 'box-shadow', 'color', 'cursor', 'display',
  'flex-direction', 'font-family', 'font-size', 'font-weight', 'gap', 'height', 'justify-content', 'left', 'letter-spacing',
  'line-height', 'margin-bottom', 'margin-top', 'opacity', 'outline-color', 'outline-width', 'overflow-x', 'overflow-y',
  'padding-bottom', 'padding-left', 'padding-right', 'padding-top', 'pointer-events', 'position', 'right', 'text-align',
  'text-decoration-line', 'text-transform', 'top', 'transform', 'transition-duration', 'visibility', 'width', 'z-index'
]

async function dump(page: Page): Promise<Record<string, string>> {
  return page.evaluate(props => {
    const out: Record<string, string> = {}
    const seen = new Map<string, number>()

    for (const el of document.querySelectorAll('body *')) {
      // Animated spinners change every frame; they are noise here.
      if (['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT'].includes(el.tagName) || el.closest('[class*="glyph-spinner"]')) {
        continue
      }

      // Stable identity: tag, id (radix ids are random, so skipped), first classes, data-slot, nth of that key.
      const id = el.id && !el.id.startsWith('radix-') ? `#${el.id.replace(/_r_[a-z0-9]+_/g, '*')}` : ''
      const cls = [...el.classList].slice(0, 3).join('.')
      const key = `${el.tagName.toLowerCase()}${id}.${cls}[${el.getAttribute('data-slot') ?? ''}]`
      const n = (seen.get(key) ?? 0) + 1

      seen.set(key, n)

      const cs = getComputedStyle(el)

      out[`${key}#${n}`] = props.map(p => cs.getPropertyValue(p)).join('|')
    }

    return out
  }, PROPS)
}

const SCREENS = [
  { name: 'welcome', configured: false, hash: '' },
  { name: 'home', configured: true, hash: '' },
  { name: 'settings-overview', configured: true, hash: '#/settings' },
  { name: 'settings-appearance', configured: true, hash: '#/settings?tab=config:appearance' }
]

test.skip(!OUT, 'set COMPUTED_OUT to record computed styles')

for (const screen of SCREENS) {
  test(`computed styles: ${screen.name}`, async ({ page }, info) => {
    await page.request.post(`${GATEWAY}/__state`, { data: { configured: screen.configured } })
    await page.addInitScript(mode => {
      localStorage.setItem('hermes-desktop-mode-v1', mode)
      localStorage.setItem('aro.desktop.firstSessionTourSeen.v1', 'true')
    }, info.project.name)
    await page.goto(`/?gateway=3101${screen.hash}`)
    await page.waitForTimeout(screen.configured ? 6000 : 4000)

    const styles = await dump(page)

    expect(Object.keys(styles).length).toBeGreaterThan(50)
    mkdirSync(OUT!, { recursive: true })
    writeFileSync(join(OUT!, `${info.project.name}-${screen.name}.json`), JSON.stringify(styles))
  })
}

test('computed styles: seeded session with approval', async ({ page }, info) => {
  await page.addInitScript(mode => localStorage.setItem('hermes-desktop-mode-v1', mode), info.project.name)
  await page.goto('/?seed=1&approval=1')
  await page.getByRole('button', { name: /continue offline/i }).click({ timeout: 60_000 })
  await expect(page.locator("[data-slot='composer-root']")).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(2500)

  const styles = await dump(page)

  mkdirSync(OUT!, { recursive: true })
  writeFileSync(join(OUT!, `${info.project.name}-session.json`), JSON.stringify(styles))
})
