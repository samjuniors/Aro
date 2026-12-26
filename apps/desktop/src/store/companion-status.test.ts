import { describe, expect, it } from 'vitest'

import { resolveCompanionStatus } from './companion-status'

const status = (
  activity: Parameters<typeof resolveCompanionStatus>[0]['activity'] = {},
  overrides: Partial<Parameters<typeof resolveCompanionStatus>[0]> = {}
) => resolveCompanionStatus({ activity, busy: false, conversationStatus: 'idle', voiceStatus: 'idle', ...overrides })

describe('OLYQA Companion real activity presentation', () => {
  it('is idle without active work or voice', () => {
    expect(status()).toMatchObject({ label: 'Idle', visual: 'idle' })
    expect(status().petOverride).toBeUndefined()
  })

  it('prioritizes microphone state over agent activity and never infers recording from pets', () => {
    expect(status({ error: true, awaitingInput: true }, { voiceStatus: 'recording' })).toMatchObject({
      label: 'Listening',
      visual: 'listening',
      petOverride: 'waiting'
    })
    expect(status({ toolRunning: true }).label).toBe('Running')
  })

  it('handles text/voice readiness and blocking without conflating their meanings', () => {
    expect(status({ awaitingInput: true, error: true }).label).toBe('Needs input')
    expect(status({ error: true })).toMatchObject({ label: 'Blocked', petOverride: 'failed' })
    expect(status({ justCompleted: true })).toMatchObject({ label: 'Ready', petOverride: 'wave' })
    expect(status({ toolRunning: true })).toMatchObject({ label: 'Running', petOverride: 'run' })
  })

  it('uses actual voice engine signals for speech and transcription', () => {
    expect(status({}, { conversationStatus: 'speaking' })).toMatchObject({ label: 'Speaking', petOverride: 'wave' })
    expect(status({}, { voiceStatus: 'transcribing' })).toMatchObject({ label: 'Thinking', petOverride: 'review' })
  })
})
