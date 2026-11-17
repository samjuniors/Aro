import * as fs from 'node:fs'
import * as path from 'node:path'

import type { DownloadItem, Event as ElectronEvent } from 'electron'

import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('Appearance navigation reaches Aro preferences, preserves edits, and exports an Aro backup', async () => {
  test.setTimeout(180_000)
  const scale = process.env.ARO_E2E_DEVICE_SCALE
  const deviceScaleFactor = scale === undefined ? undefined : Number(scale)
  if (deviceScaleFactor !== undefined && ![1, 1.25, 1.5].includes(deviceScaleFactor)) {
    throw new Error('ARO_E2E_DEVICE_SCALE must be 1, 1.25 or 1.5')
  }

  fixture = await setupMockBackend({ deviceScaleFactor })
  await waitForAppReady(fixture, 120_000)
  const { page } = fixture
  if (deviceScaleFactor !== undefined) {
    expect(await page.evaluate(() => window.devicePixelRatio)).toBeCloseTo(deviceScaleFactor)
  }

  await page.getByRole('button', { name: /^Open profile menu:/ }).click()
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: 'Appearance', exact: true }).click()
  const preferences = page.locator('#aro-appearance-settings')
  await expect(preferences).toBeVisible()
  await expect(page).toHaveURL(/tab=config%3Aappearance.*page=general/)

  const companionTab = page.getByRole('button', { name: 'Companion', exact: true })
  const generalTab = page.getByRole('button', { name: 'General', exact: true })
  await companionTab.click()
  const companion = page.getByRole('region', { name: 'Aro Companion preferences' })
  await expect(companion.getByRole('status')).toHaveText('Active appearance: Aro Wisp.')
  await expect(companion.getByTestId('aro-wisp').locator('stop').first()).toHaveCSS('stop-color', 'rgb(246, 247, 250)')
  const pet = companion.getByRole('radio', { name: 'My Petdex pet' })
  await pet.focus()
  await pet.press('Space')
  await expect(pet).toBeChecked()
  await expect(companion.getByText('Active appearance: Aro Wisp.')).toBeVisible()
  await companion.getByText('Classic orb', { exact: true }).click()
  await expect(companion.getByRole('radio', { name: 'Classic orb' })).toBeChecked()

  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await expect(preferences).toHaveCount(0)
  const codexTheme = page.getByRole('button', { name: /^Codex Desktop\b/ })
  await codexTheme.click()
  await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'codex')
  await page.getByRole('button', { name: 'Obsidian', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'obsidian')
  await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
  await codexTheme.click()

  await generalTab.click()
  await preferences.getByRole('button', { name: 'compact', exact: true }).click()
  const reduced = preferences.getByRole('button', { name: 'reduced', exact: true })
  await reduced.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')

  await page.reload()
  await expect(preferences).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'codex')
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  await companionTab.click()
  await expect(companion.getByRole('radio', { name: 'Classic orb' })).toBeChecked()
  await generalTab.click()

  const exportPath = path.join(fixture.sandbox.root, 'backup.json')
  await fixture.app.evaluate(({ session }, savePath) => {
    session.defaultSession.once('will-download', (_event: ElectronEvent, item: DownloadItem) => {
      ;(globalThis as typeof globalThis & { settingsExportFilename?: string }).settingsExportFilename = item.getFilename()
      item.setSavePath(savePath)
    })
  }, exportPath)
  await page.getByRole('button', { name: 'Export config', exact: true }).click()
  const exportDialog = page.getByRole('dialog').filter({ hasText: 'Export complete Aro configuration?' })
  await expect(exportDialog).toContainText('This backup may contain API keys, tokens or other secrets.')
  expect(fs.existsSync(exportPath)).toBe(false)
  await exportDialog.getByRole('button', { name: 'Export config', exact: true }).click()
  await expect.poll(() => fs.existsSync(exportPath)).toBe(true)
  expect(await fixture.app.evaluate(() =>
    (globalThis as typeof globalThis & { settingsExportFilename?: string }).settingsExportFilename
  )).toBe('aro-config.json')
  await expect.poll(() => {
    try {
      return Boolean(JSON.parse(fs.readFileSync(exportPath, 'utf8')).model)
    } catch {
      return false
    }
  }).toBe(true)
  const heading = preferences.getByRole('heading', { name: 'Appearance', exact: true })
  await heading.scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath('appearance-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 720, height: 800 })
  await heading.scrollIntoViewIfNeeded()
  await expect(heading).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('appearance-narrow.png'), fullPage: true })
})
