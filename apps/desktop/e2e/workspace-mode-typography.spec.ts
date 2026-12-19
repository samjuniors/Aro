import { setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

test('audit the built desktop routes, settings alignment, and workspace switching', async () => {
  test.setTimeout(120_000)
  const fixture = await setupMockBackend()
  const { page } = fixture

  try {
    await waitForAppReady(fixture)
    await page.setViewportSize({ width: 1280, height: 880 })
    const rail = page.getByRole('navigation', { name: 'App navigation' })
    const switchTo = async (current: string, next: string) => {
      await rail.getByRole('button', { name: `Switch workspace mode (${current})` }).press('ArrowDown')
      await page.getByRole('menuitemradio', { name: next, exact: true }).press('Enter')
    }

    await switchTo('OLYQA', 'OLYQA Bots')
    await expect(page.getByRole('heading', { name: 'OLYQA Bots' })).toBeVisible()
    await page.getByRole('button', { name: 'Toggle sidebar', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'OLYQA Bots' })).toBeHidden()
    await switchTo('OLYQA Bots', 'OLYQA')
    await expect(page.getByRole('button', { name: 'New chat', exact: true })).toBeVisible()
    await page.setViewportSize({ width: 600, height: 880 })
    await switchTo('OLYQA', 'OLYQA Bots')
    await expect(page.getByRole('heading', { name: 'OLYQA Bots' })).toBeVisible()
    await switchTo('OLYQA Bots', 'OLYQA')
    await expect(page.getByRole('button', { name: 'New chat', exact: true })).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 880 })
    console.log('OLYQA → Bots → OLYQA, both collapsed and at narrow layout')

    await page.getByRole('button', { name: /^Open profile menu:/ }).click()
    await page.getByRole('menuitem', { name: 'Settings', exact: true }).click()
    const details = page.locator('.aro-settings-page [data-slot="overlay-main"]')
    const generalHeading = details.locator('[data-slot="settings-heading"] h2')
    await expect(generalHeading).toBeVisible()
    const headingSize = await generalHeading.evaluate(el => getComputedStyle(el).fontSize)
    const settingsNav = page.locator('.aro-settings-page [data-slot="overlay-sidebar"]')
    await settingsNav.getByRole('button', { name: 'More settings', exact: true }).click()
    await settingsNav.getByRole('button', { name: 'Browser', exact: true }).click()
    const browserHeading = details.getByRole('heading', { name: 'Browser', exact: true })
    await expect(browserHeading).toBeVisible()
    await expect(browserHeading).toHaveCSS('font-size', headingSize)
    const settingsBody = details.locator('[data-slot="settings-content"] > div').first()
    await expect(settingsBody).toBeVisible()
    for (const width of [1280, 720]) {
      await page.setViewportSize({ width, height: 880 })
      const [headingX, contentX] = await Promise.all([
        browserHeading.evaluate(el => el.getBoundingClientRect().left),
        settingsBody.evaluate(el => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft || '0'))
      ])
      expect(headingX).toBeCloseTo(contentX, 0)
    }
    console.log(`OLYQA Settings headings ${headingSize} with matching content inset at 1280px and 720px`)
    await page.getByRole('button', { name: 'Close settings', exact: true }).click()

    for (const [button, heading] of [
      ['Chats', 'Sessions'],
      ['Scheduled tasks', 'Scheduled jobs'],
      ['Skills and connectors', 'Capabilities'],
      ['Artifacts', 'Artifacts']
    ]) {
      await rail.getByRole('button', { name: button, exact: true }).click()
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      console.log(`Visible heading for ${button}: ${heading}`)
      await page.keyboard.press('Escape')
    }
  } finally {
    await fixture.cleanup()
  }
})
