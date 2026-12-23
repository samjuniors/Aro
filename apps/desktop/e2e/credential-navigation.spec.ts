import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('credential grouping keeps legacy routes and narrow keyboard navigation', async () => {
  test.setTimeout(180_000)
  fixture = await setupMockBackend()
  await waitForAppReady(fixture, 120_000)
  const { page } = fixture
  const routes = [
    ['providers&pview=accounts', 'Accounts & Providers', 'pview:accounts'],
    ['providers&pview=keys', 'Accounts & Providers', 'pview:keys'],
    ['providers&pview=custom-endpoints', 'Accounts & Providers', 'pview:custom-endpoints'],
    ['keys&kview=tools', 'Credentials', 'kview:tools'],
    ['keys&kview=settings', 'Credentials', 'kview:settings'],
    ['vault&page=credentials', 'Credentials', 'vault:credentials'],
    ['vault&page=sources', 'Credentials', 'vault:sources']
  ] as const

  for (const [query, group, child] of routes) {
    await page.evaluate(query => {
      location.hash = `#/settings?tab=${query}`
    }, query)
    await expect(page.getByRole('navigation', { name: group, exact: true })).toBeVisible()
    await expect(page.locator(`[data-tour="nav-${child}"]`)).toHaveAttribute('aria-current', 'page')
  }

  await page.locator('[data-tour="nav-vault:credentials"]').click()
  await expect(page).toHaveURL(/tab=vault.*page=credentials/)
  await page.screenshot({ animations: 'disabled', path: test.info().outputPath('credentials-wide.png') })
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Credentials', exact: true })).toBeVisible({ timeout: 60_000 })
  await page.setViewportSize({ width: 720, height: 800 })
  const dropdown = page.getByRole('button', { name: 'Passwords & Logins', exact: true })
  await expect(dropdown).toBeVisible()
  await dropdown.focus()
  await page.keyboard.press('Enter')
  const managers = page.getByRole('menuitem', { name: 'Password managers', exact: true })
  await expect(managers).toBeVisible()
  await managers.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/tab=vault.*page=sources/)
  await expect(page.getByRole('navigation', { name: 'Credentials', exact: true })).toBeVisible()
  await expect(page.locator('[data-slot="overlay-main"]')).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: test.info().outputPath('credentials-narrow.png') })
})
