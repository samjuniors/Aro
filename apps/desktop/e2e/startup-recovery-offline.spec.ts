/**
 * Windows Electron E2E acceptance test for startup failure recovery and
 * offline workspace usability when the agent backend is unavailable.
 *
 * Prerequisite: `node apps/desktop/scripts/build.mjs` must have built dist/.
 */

import { type DeadBackendFixture, setupDeadBackend, waitForBootFailure } from './fixtures'
import { allowErrorBanners, expect, test } from './test'

let fixture: DeadBackendFixture | null = null

test.afterAll(async () => {
  await fixture?.cleanup()
  fixture = null
})

test.describe('startup recovery and offline workspace mode', () => {
  test.beforeEach(() => {
    allowErrorBanners()
  })

  test('allows continuing into the OLYQA workspace offline and reopening recovery', async () => {
    fixture = await setupDeadBackend({ fakeError: true })
    const { page } = fixture

    await waitForBootFailure(page, 90_000)

    const continueOffline = page.getByTestId('boot-continue-offline')
    await expect(continueOffline).toBeVisible()
    await continueOffline.click()

    // Blocking recovery dialog dismisses and non-blocking offline banner appears.
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10_000 })
    const banner = page.getByTestId('offline-runtime-banner')
    await expect(banner).toBeVisible({ timeout: 10_000 })
    await expect(banner).toContainText(/Offline workspace/i)

    // Underlying OLYQA workspace root remains rendered and interactive.
    const rootInteractive = await page.evaluate(() => {
      const root = document.getElementById('root')

      return Boolean(root && root.childElementCount > 0)
    })

    expect(rootInteractive).toBe(true)

    // User can reopen recovery details at any time to retry or repair.
    await page.getByTestId('offline-open-recovery').click()
    await expect(page.getByTestId('boot-continue-offline')).toBeVisible({ timeout: 10_000 })
  })
})
