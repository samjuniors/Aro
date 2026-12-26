import { describe, expect, it } from 'vitest'

import type { HermesConfigRecord } from '@/types/hermes'

import { voiceFieldVisible } from './helpers'

const cfg = (over: Record<string, unknown> = {}): HermesConfigRecord =>
  ({
    tts: { provider: 'edge', edge: {}, openai: {} },
    stt: { enabled: true, provider: 'local', local: {}, groq: {} },
    ...over
  }) as unknown as HermesConfigRecord

describe('voiceFieldVisible', () => {
  it('always shows top-level + non-provider keys', () => {
    const config = cfg()

    for (const key of ['tts.provider', 'stt.enabled', 'stt.provider', 'voice.auto_tts']) {
      expect(voiceFieldVisible(key, config)).toBe(true)
    }
  })

  it('shows only the selected TTS provider sub-fields', () => {
    const config = cfg()
    expect(voiceFieldVisible('tts.edge.voice', config)).toBe(true)
    expect(voiceFieldVisible('tts.openai.voice', config)).toBe(false)
    expect(voiceFieldVisible('tts.elevenlabs.voice_id', config)).toBe(false)
  })

  it('shows only the selected STT provider sub-fields', () => {
    const config = cfg()
    expect(voiceFieldVisible('stt.local.model', config)).toBe(true)
    expect(voiceFieldVisible('stt.groq.model', config)).toBe(false)
  })

  it('keeps automatic STT distinct from the fixed TTS default without guessing a provider', () => {
    const unset = { tts: {}, stt: { enabled: true } } as unknown as HermesConfigRecord
    expect(voiceFieldVisible('tts.edge.voice', unset)).toBe(true)
    expect(voiceFieldVisible('tts.openai.voice', unset)).toBe(false)
    expect(voiceFieldVisible('stt.local.model', unset)).toBe(false)
    expect(voiceFieldVisible('stt.openai.model', unset)).toBe(false)
  })

  it('shows live-only controls only for modes resolved as GPT-Live without changing config', () => {
    for (const [mode, isLive] of [
      [undefined, false],
      ['chained', false],
      ['unknown', false],
      ['gpt-live', true],
      [' GPT_LIVE ', true],
      ['gptlive', true],
      ['live', true]
    ] as const) {
      const config = cfg({ voice: { voice_chat_mode: mode, gpt_live: { voice: 'cedar', instructions: 'saved' } } })
      const before = JSON.stringify(config)

      for (const key of ['voice.gpt_live.voice', 'voice.gpt_live.instructions', 'voice.gpt_live.model']) {
        expect(voiceFieldVisible(key, config)).toBe(isLive)
      }

      expect(voiceFieldVisible('voice.voice_chat_mode', config)).toBe(true)
      expect(voiceFieldVisible('voice.max_recording_seconds', config)).toBe(true)
      expect(JSON.stringify(config)).toBe(before)
    }
  })

  it('hides every STT provider sub-field when STT is disabled', () => {
    const config = cfg({ stt: { enabled: false, provider: 'local', local: {} } })
    expect(voiceFieldVisible('stt.local.model', config)).toBe(false)
    // ...but the enable/provider toggles themselves stay visible.
    expect(voiceFieldVisible('stt.enabled', config)).toBe(true)
    expect(voiceFieldVisible('stt.provider', config)).toBe(true)
  })
})
