import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { parse } from 'yaml'

import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('bounded speed policies link to their existing editor without rewriting saved settings', async () => {
  test.setTimeout(180_000)
  fixture = await setupMockBackend({
    extraConfig: '\nagent:\n  service_tier: auto\n  fast_auto_seconds: 37\nauxiliary:\n  vision:\n    provider: custom:mock\n    model: mock-model\n    reasoning_effort: false\nmodel_overrides:\n  custom:mock:\n    mock-model:\n      supports_reasoning: false\n',
    mockServer: { extraModels: ['gpt-5.4'] }
  })
  await waitForAppReady(fixture, 120_000)
  const { page, sandbox } = fixture
  const config = () => parse(readFileSync(join(sandbox.hermesHome, 'config.yaml'), 'utf8'))

  // Advertise a catalog-fast model through the loopback server, using actual
  // config/catalog routes. This journey does not send inference or buy capacity.
  await page.evaluate(async () => {
    await (window as any).hermesDesktop.api({
      path: '/api/config', method: 'PUT', body: { config: { model: { default: 'gpt-5.4' } } }
    })
  })
  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:model&page=main'
  })
  const before = config()

  await expect(page.getByText('Automatic — each turn', { exact: true })).toBeVisible()
  expect(config()).toEqual(before)
  const edit = page.getByRole('link', { name: 'Edit speed policy' })

  await edit.focus()
  await page.keyboard.press('Enter')
  const tier = page.locator('[id="setting-field-agent.service_tier"]')

  await expect(tier).toBeFocused()
  await expect(page).toHaveURL(/tab=config%3Aadvanced.*page=runtime/)
  await expect(page).not.toHaveURL(/field=/)
  expect(config()).toEqual(before)
  const selector = tier.getByRole('combobox')

  await selector.click()
  await page.getByRole('option', { name: 'Cold', exact: true }).click()
  await expect.poll(() => config().agent.service_tier).toBe('cold')
  expect(config().agent.fast_auto_seconds).toBe(37)
  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:model&page=main'
  })
  await expect(page.getByText('First turn only', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('model-speed-cold.png') })
  await page.getByRole('link', { name: 'Edit speed policy' }).click()
  await selector.click()
  await page.getByRole('option', { name: 'Normal', exact: true }).click()
  await expect.poll(() => config().agent.service_tier).toBe('normal')
  expect(config().agent.fast_auto_seconds).toBe(37)
  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:model&page=main'
  })
  await expect(page.getByRole('link', { name: 'Edit speed policy' })).toHaveCount(0)
  await expect(page.getByRole('switch')).not.toBeChecked()

  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:model&page=auxiliary'
  })
  const beforeAux = config()


  await page.getByRole('button', { name: 'Change', exact: true }).first().click()
  await expect(page.getByRole('combobox', { name: 'Vision reasoning effort' })).toHaveCount(0)
  const reveal = page.getByRole('button', { name: 'Edit reasoning override' })

  await reveal.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('combobox', { name: 'Vision reasoning effort' })).toHaveText('Off')
  await expect(page.getByRole('combobox', { name: 'Vision reasoning effort' })).toBeFocused()
  expect(config()).toEqual(beforeAux)
  await page.getByRole('combobox', { name: 'Vision model' }).click()
  await page.getByRole('option', { name: 'gpt-5.4', exact: true }).click()
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect.poll(() => config().auxiliary.vision.model).toBe('gpt-5.4')
  expect(config().auxiliary.vision.reasoning_effort).toBe('none')
  expect(config().agent.fast_auto_seconds).toBe(37)
  await page.getByRole('button', { name: 'Change', exact: true }).first().click()
  await expect(page.getByRole('combobox', { name: 'Vision reasoning effort' })).toHaveText('Off')
  const beforeDisclosure = config()

  await page.getByRole('combobox', { name: 'Vision model' }).click()
  await page.getByRole('option', { name: 'mock-model', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Vision reasoning effort' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit reasoning override' }).click()
  await expect(page.getByRole('combobox', { name: 'Vision reasoning effort' })).toHaveText('Off')
  expect(config()).toEqual(beforeDisclosure)
  await page.screenshot({ path: test.info().outputPath('auxiliary-reasoning-off.png') })
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(config()).toEqual(beforeDisclosure)
})
