/**
 * E2E onboarding tests — verify the provider picker appears when no
 * inference provider is configured.
 *
 * Launches the app with an empty config.yaml (no providers). The renderer
 * should detect the unconfigured state and show the DesktopOnboardingOverlay
 * with provider options / API key form.
 *
 * Prerequisite: `npm run build` must have been run so dist/ exists.
 */

import { test } from './test'
import { expect } from '@playwright/test'

import { type NoProviderFixture, setupNoProvider, waitForAppReady, waitForOnboarding } from './fixtures'
import { expectVisualSnapshot } from './visual-snapshot'

let fixture: NoProviderFixture | null = null

test.afterAll(async () => {
  await fixture?.cleanup()
  fixture = null
})

test.describe('onboarding with no provider configured', () => {
  test('onboarding overlay appears on first boot', async () => {
    fixture = await setupNoProvider()

    // The app should boot (hermes serve starts fine even without a provider),
    // but the renderer should show the onboarding overlay because no
    // provider is configured.
    await waitForOnboarding(fixture.page, 90_000)

    const setup = fixture.page.getByRole('region', { name: 'OLYQA setup', exact: true })
    await setup.getByRole('button', { name: 'Use a cloud account', exact: true }).click()
    await expect(setup.getByRole('button', { name: /Nous Portal/ })).toBeVisible()
    await expect(setup.getByText('Recommended', { exact: true })).toHaveCount(0)
    await setup.getByRole('button', { name: 'Back', exact: true }).click()
    await waitForOnboarding(fixture.page)
  })

  test('onboarding, deferred workspace entry and return', async () => {
    if (!fixture) {
      test.skip(true, 'Previous test failed — no app running')

      return
    }

    const setup = fixture.page.getByRole('region', { name: 'OLYQA setup', exact: true })
    await expect(setup.locator('.aro-setup-actions button')).toHaveCount(3)
    await fixture.page.screenshot({ animations: 'disabled', path: test.info().outputPath('welcome.png') })
    await setup.getByRole('button', { name: 'Paste an API key', exact: true }).click()
    await expect(setup.getByRole('heading', { name: 'Add an API key to get started' })).toBeVisible()
    await fixture.page.screenshot({ animations: 'disabled', path: test.info().outputPath('api-key.png') })
    await setup.getByRole('button', { name: 'Back to sign in', exact: true }).click()
    await setup.getByRole('button', { name: 'Paste an API key', exact: true }).click()
    await setup.getByRole('button', { name: 'Set up later', exact: true }).click()
    await waitForAppReady(fixture)
    await expect(fixture.page.getByRole('region', { name: 'OLYQA setup', exact: true })).toHaveCount(0)
    await expectVisualSnapshot(fixture.page, { name: 'onboarding-workspace', app: fixture.app })
    await fixture.page.reload()
    await waitForAppReady(fixture)
    await expect(fixture.page.getByRole('region', { name: 'OLYQA setup', exact: true })).toHaveCount(0)
  })
})
