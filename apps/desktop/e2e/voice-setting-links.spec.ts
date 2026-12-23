import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { parse } from 'yaml'

import { type MockBackendFixture, setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

let fixture: MockBackendFixture | undefined

test.afterAll(async () => {
  await fixture?.cleanup()
})

test('inactive voice links reveal only the target without activating a provider', async () => {
  test.setTimeout(180_000)
  fixture = await setupMockBackend({
    extraConfig: `
voice:
  voice_chat_mode: chained
  gpt_live:
    voice: cedar
    instructions: saved-live-instructions
stt:
  enabled: true
  local:
    model: base
  deepinfra:
    model: inactive-stt
tts:
  provider: edge
  deepinfra:
    model: inactive-tts
    voice: inactive-voice
`
  })
  await waitForAppReady(fixture, 120_000)
  const { page, sandbox } = fixture
  const config = () => parse(readFileSync(join(sandbox.hermesHome, 'config.yaml'), 'utf8'))
  const field = (key: string) => page.locator(`[id="setting-field-${key}"]`)

  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:voice&page=transcription'
  })
  const provider = field('stt.provider').getByRole('combobox')

  await expect(provider).toHaveText('Automatic')
  await expect(field('stt.local.model')).toHaveCount(0)
  await expect(field('stt.deepinfra.model')).toHaveCount(0)
  expect(config().stt).not.toHaveProperty('provider')
  await page.screenshot({ path: test.info().outputPath('stt-automatic.png') })
  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:voice&page=transcription&field=stt.local.model'
  })
  const localModel = field('stt.local.model').getByRole('combobox')

  await expect(localModel).toHaveText('Base')
  await expect(page).not.toHaveURL(/field=/)
  await localModel.click()
  await page.getByRole('option', { name: 'Small', exact: true }).click()
  await expect.poll(() => config().stt.local.model).toBe('small')
  expect(config().stt).not.toHaveProperty('provider')
  await provider.click()
  await page.getByRole('option', { name: 'Local', exact: true }).click()
  await expect.poll(() => config().stt.provider).toBe('local')
  await field('stt.enabled').getByRole('switch').click()
  await expect.poll(() => config().stt.enabled).toBe(false)

  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:voice&page=conversation'
  })
  const liveKey = 'voice.gpt_live.instructions'
  const mode = field('voice.voice_chat_mode').getByRole('combobox')

  await expect(mode).toBeVisible()
  await expect(field(liveKey)).toHaveCount(0)
  await expect(field('voice.gpt_live.voice')).toHaveCount(0)
  await mode.click()
  await page.getByRole('option', { name: /gpt.live/i }).click()
  await expect.poll(() => config().voice.voice_chat_mode).toBe('gpt-live')
  await expect(field(liveKey).getByRole('textbox')).toHaveValue('saved-live-instructions')
  await mode.click()
  await page.getByRole('option', { name: /chained/i }).click()
  await expect.poll(() => config().voice.voice_chat_mode).toBe('chained')
  await expect(field(liveKey)).toHaveCount(0)
  expect(config().voice.gpt_live).toMatchObject({ voice: 'cedar', instructions: 'saved-live-instructions' })

  const beforeLiveLink = config()
  await page.evaluate(() => {
    location.hash = '#/settings?tab=config:voice&page=conversation&field=voice.gpt_live.instructions'
  })
  const liveInstructions = field(liveKey).getByRole('textbox')

  await expect(liveInstructions).toHaveValue('saved-live-instructions')
  await expect(page).not.toHaveURL(/field=/)
  await expect(field(liveKey)).toBeFocused()
  expect(config()).toEqual(beforeLiveLink)
  await liveInstructions.fill('edited-live-instructions')
  await liveInstructions.blur()
  await expect.poll(() => config().voice.gpt_live.instructions).toBe('edited-live-instructions')
  expect(config().voice.voice_chat_mode).toBe('chained')
  expect(config().voice.gpt_live.voice).toBe('cedar')
  await page.screenshot({ path: test.info().outputPath('gpt-live-linked.png') })


  for (const [domain, child] of [
    ['tts', 'speech'],
    ['stt', 'transcription']
  ] as const) {
    const key = `${domain}.deepinfra.model`
    const before = config()
    await page.evaluate(
      ({ key, child }) => {
        location.hash = `#/settings?tab=config:voice&page=${child}&field=${key}`
      },
      { key, child }
    )
    const input = field(key).getByRole('textbox')
    await expect(input).toHaveValue(`inactive-${domain}`)
    await expect(page).not.toHaveURL(/field=/)
    await expect(field(key)).toBeFocused()
    await expect(field('tts.deepinfra.voice')).toHaveCount(0)
    expect(config()).toEqual(before)
    await input.fill(`edited-${domain}`)
    await expect.poll(() => config()[domain].deepinfra.model).toBe(`edited-${domain}`)
    expect(config().tts.provider).toBe('edge')
    expect(config().stt).toMatchObject({ enabled: false, provider: 'local' })
    await page.screenshot({ animations: 'disabled', path: test.info().outputPath(`${domain}-linked.png`) })

    await page.evaluate(() => {
      location.hash = '#/settings?tab=config:voice&page=conversation'
    })
    await expect(field(key)).toHaveCount(0)
    await page.evaluate(child => {
      location.hash = `#/settings?tab=config:voice&page=${child}`
    }, child)
    await expect(field(`${domain}.provider`)).toBeVisible()
    await expect(field(key)).toHaveCount(0)
  }
})
