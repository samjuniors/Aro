import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'

import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('supported voice providers reveal scoped fields and preserve inactive configuration', async () => {
  test.setTimeout(180_000)
  fixture = await setupMockBackend({
    extraConfig: `
stt:
  enabled: true
  provider: local
  local:
    model: base
  deepinfra:
    model: saved-stt
tts:
  provider: edge
  edge:
    voice: saved-voice
  deepinfra:
    model: saved-tts
    voice: saved-deepinfra-voice
`
  })
  await waitForAppReady(fixture, 120_000)
  const { page, sandbox } = fixture
  const config = () => parse(readFileSync(join(sandbox.hermesHome, 'config.yaml'), 'utf8'))
  const originalModel = config().model
  const field = (key: string) => page.locator(`[id="setting-field-${key}"]`)
  const choose = async (domain: string, provider: string) => {
    await field(`${domain}.provider`).getByRole('combobox').click()
    await page.getByRole('option', { name: new RegExp(`^${provider}$`, 'i') }).click()
  }

  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:voice&page=transcription'
  })
  await expect(field('stt.local.model')).toBeVisible()
  await expect(field('stt.deepinfra.model')).toHaveCount(0)
  await choose('stt', 'deepinfra')
  await expect(field('stt.local.model')).toHaveCount(0)
  const model = field('stt.deepinfra.model').getByRole('textbox')
  await expect(model).toHaveValue('saved-stt')
  await model.fill('custom-stt-model')
  await expect.poll(() => config().stt.deepinfra.model).toBe('custom-stt-model')
  await choose('stt', 'local')
  await expect.poll(() => config().stt.provider).toBe('local')
  expect(config().stt.deepinfra.model).toBe('custom-stt-model')

  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:voice&page=speech'
  })
  await choose('tts', 'deepinfra')
  await expect(field('tts.deepinfra.model').getByRole('textbox')).toHaveValue('saved-tts')
  await expect.poll(() => config().tts.provider).toBe('deepinfra')
  await page.screenshot({ animations: 'disabled', path: test.info().outputPath('deepinfra-speech.png') })
  await choose('tts', 'edge')
  await expect.poll(() => config().tts.provider).toBe('edge')
  expect(config().tts.edge.voice).toBe('saved-voice')
  expect(config().tts.deepinfra.voice).toBe('saved-deepinfra-voice')
  expect(config().stt.local.model).toBe('base')
  expect(config().model).toEqual(originalModel)
})
