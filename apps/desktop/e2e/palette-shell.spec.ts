import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('color palettes preserve the Codex shell and settings geometry', async () => {
  test.setTimeout(180_000)
  fixture = await setupMockBackend()
  await waitForAppReady(fixture, 120_000)
  const { page } = fixture

  const openAppearance = async () => {
    await page.getByRole('button', { name: /^Open profile menu:/ }).click()
    await page.getByRole('menuitem', { name: 'Settings', exact: true }).click()
    await page.locator('[data-slot="overlay-sidebar"]').getByRole('button', { name: 'Appearance', exact: true }).click()
    await page.getByRole('button', { name: 'Theme', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Theme', exact: true })).toBeVisible()
  }

  const choosePalette = async (label: string, id: string) => {
    if (id !== 'codex') {
      const more = page.getByText('More themes and imports', { exact: true })
      if (await more.locator('..').getAttribute('open') === null) {
        await more.click()
      }
    }
    await page.getByRole('button', { name: new RegExp('^' + label + '\\b') }).first().click()
  }

  await openAppearance()

  const geometry = () => page.evaluate(() => {
    return ['.aro-codex-rail', '.app-titlebar', '[data-slot="overlay-sidebar"]', '[data-slot="overlay-main"]'].map(selector => {
      const element = document.querySelector(selector)!
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)

      return { x: Math.round(rect.x), width: Math.round(rect.width), font: style.fontFamily }
    })
  })

  let baseline: Awaited<ReturnType<typeof geometry>> | undefined
  let composerBaseline: { x: number; width: number; radius: string } | undefined
  const colors = new Set<string>()

  const palettes = [
    ['OLYQA Signature', 'codex'], ['Obsidian', 'obsidian'], ['Daylight', 'daylight'],
    ['Nord', 'nord'], ['Ember', 'ember'], ['Paper', 'paper'], ['Ink', 'ink']
  ] as const

  for (const [label, id] of palettes) {
    await choosePalette(label, id)
    await expect(page.locator('html')).toHaveAttribute('data-theme', id)
    await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
    await expect(page.getByRole('navigation', { name: 'App navigation', exact: true })).toBeVisible()
    const current = await geometry()
    baseline ??= current
    expect(current).toEqual(baseline)
    colors.add(await page.locator('.aro-codex-rail').evaluate(element => getComputedStyle(element).color))

    if (id === 'codex' || id === 'daylight') {
      await page.getByRole('heading', { name: 'Theme', exact: true }).scrollIntoViewIfNeeded()
      await page.screenshot({ path: test.info().outputPath(`${id}-desktop.png`) })
    }

    await page.getByRole('button', { name: 'Close settings', exact: true }).click()
    const composer = page.locator('[data-slot="composer-surface"]').first()

    await expect(composer).toBeVisible()

    const composerGeometry = await composer.evaluate(element => {
      const rect = element.getBoundingClientRect()

      return { x: Math.round(rect.x), width: Math.round(rect.width), radius: getComputedStyle(element).borderRadius }
    })

    composerBaseline ??= composerGeometry
    expect(composerGeometry).toEqual(composerBaseline)
    await expect(page.locator('[contenteditable="true"]').first()).toHaveAttribute('data-placeholder', 'Describe a change, a bug or a feature…')
    await openAppearance()
  }

  expect(colors.size).toBeGreaterThan(1)
  await choosePalette('OLYQA Signature', 'codex')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Theme', exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'codex')
  await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
  await page.setViewportSize({ width: 720, height: 800 })
  await expect(page.getByRole('navigation', { name: 'App navigation', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('codex-narrow.png') })
})
