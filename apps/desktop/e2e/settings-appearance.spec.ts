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
  fixture = await setupMockBackend()
  await waitForAppReady(fixture, 120_000)
  const { page } = fixture

  await page.getByRole('button', { name: /^Settings/ }).click()
  await page.getByRole('button', { name: 'Appearance', exact: true }).click()
  const preferences = page.locator('#aro-appearance-settings')
  await expect(preferences).toBeVisible()
  await expect(page).toHaveURL(/tab=config%3Aappearance.*page=general/)

  await preferences.getByRole('button').filter({ hasText: 'data-design="codex"' }).click()
  await preferences.getByRole('button', { name: 'Codex Desktop', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-design', 'codex')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'codex')
  await preferences.getByRole('button', { name: 'Obsidian', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'obsidian')
  await expect(page.locator('html')).toHaveAttribute('data-design', 'codex')
  await preferences.getByRole('button', { name: 'Codex Desktop', exact: true }).click()

  await preferences.getByRole('button', { name: 'compact', exact: true }).click()
  const reduced = preferences.getByRole('button', { name: 'reduced', exact: true })
  await reduced.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')

  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await expect(preferences).toHaveCount(0)
  await page.getByRole('button', { name: 'General', exact: true }).click()
  await expect(preferences).toBeVisible()
  await page.reload()
  await expect(preferences).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('html')).toHaveAttribute('data-design', 'codex')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'codex')
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')

  const exportPath = path.join(fixture.sandbox.root, 'backup.json')
  await fixture.app.evaluate(({ session }, savePath) => {
    session.defaultSession.once('will-download', (_event: ElectronEvent, item: DownloadItem) => {
      ;(globalThis as typeof globalThis & { settingsExportFilename?: string }).settingsExportFilename = item.getFilename()
      item.setSavePath(savePath)
    })
  }, exportPath)
  await page.getByRole('button', { name: 'Export config', exact: true }).click()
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
  const heading = preferences.getByRole('heading', { name: 'Aro Design System & Preferences', exact: true })
  await heading.scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath('appearance-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 720, height: 800 })
  await heading.scrollIntoViewIfNeeded()
  await expect(heading).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('appearance-narrow.png'), fullPage: true })
})

