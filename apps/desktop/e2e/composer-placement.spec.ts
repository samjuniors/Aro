import { waitForChatReady } from '../../../tests-js/scripts/desktop-chat-smoke'
import { MOCK_REPLY } from '../../../tests-js/scripts/mock-server'
import { type MockBackendFixture, setupMockBackend } from './fixtures'
import { expect, test } from './test'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('keeps the floating composer compact and preserves the draft across keyboard docking', async () => {
  test.setTimeout(180_000)
  fixture = await setupMockBackend()
  const { page } = fixture
  await waitForChatReady(page, 120_000)
  const dock = page.locator('[data-slot="composer-dock"]:visible').first()
  const editor = dock.getByRole('textbox', { name: 'Message', exact: true })
  const floatButton = dock.getByRole('button', { name: 'Float composer', exact: true })
  const dockButton = dock.getByRole('button', { name: 'Dock composer', exact: true })
  const send = dock.getByRole('button', { name: 'Send', exact: true })
  const prompt = 'Keep this draft when I move the composer.'

  await expect(editor).toBeVisible()
  await expect(floatButton).toHaveCount(0)
  await page.getByRole('button', { name: /^Open profile menu:/ }).click()
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click()
  await page.locator('[data-slot="overlay-sidebar"]').getByRole('button', { name: 'Appearance', exact: true }).click()
  await page.getByRole('button', { name: 'Window & layout', exact: true }).click()
  const preference = page.getByRole('switch', { name: 'Floating Composer', exact: true })
  await expect(preference).not.toBeChecked()
  await preference.press('Space')
  await expect(preference).toBeChecked()
  await page.getByRole('button', { name: 'Close settings', exact: true }).click()

  await editor.fill(prompt)
  const dockedWidth = (await dock.boundingBox())!.width

  await editor.focus()
  await page.keyboard.press('Tab')
  await expect(floatButton).toBeFocused()
  await expect(floatButton).not.toHaveCSS('box-shadow', 'none')
  await floatButton.press('Enter')
  await expect(dock).toHaveAttribute('data-popped-out', '')
  await expect(editor).toBeFocused()
  await expect(editor).toHaveText(prompt)
  await expect(send).toBeInViewport()
  const measureFloat = () =>
    dock.evaluate(element => {
      const box = element.getBoundingClientRect()
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
      const preferred = parseFloat(getComputedStyle(element).getPropertyValue('--composer-popout-width')) * rem
      return { left: box.left, right: box.right, width: box.width, preferred, viewport: window.innerWidth }
    })
  const desktop = await measureFloat()
  expect(desktop.width).toBeLessThan(dockedWidth)
  expect(desktop.width).toBeCloseTo(desktop.preferred)
  await page.screenshot({ path: test.info().outputPath('floating-desktop.png'), animations: 'disabled' })

  await page.setViewportSize({ width: 720, height: 800 })
  await expect.poll(async () => (await measureFloat()).viewport).toBe(720)
  await expect.poll(async () => (await measureFloat()).left).toBeGreaterThanOrEqual(0)
  await expect.poll(async () => (await measureFloat()).right).toBeLessThanOrEqual(720)
  const narrow = await measureFloat()
  expect(narrow.width).toBeCloseTo(narrow.preferred)
  await expect(send).toBeInViewport({ ratio: 1 })
  await expect(dock.getByRole('button', { name: /^Approval mode:/ })).toBeInViewport({ ratio: 1 })
  await expect(dock.getByRole('button', { name: 'mock-model', exact: true })).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('floating-narrow.png'), animations: 'disabled' })

  await page.keyboard.press('Tab')
  await expect(dockButton).toBeFocused()
  await dockButton.press('Space')
  await expect(dock).not.toHaveAttribute('data-popped-out', '')
  await expect(editor).toBeFocused()
  await expect(editor).toHaveText(prompt)
  await expect(floatButton).toBeVisible()
  await expect(send).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('docked-narrow.png'), animations: 'disabled' })

  await editor.press('Enter')
  await expect(page.getByText(MOCK_REPLY, { exact: true })).toBeVisible({ timeout: 40_000 })
})
