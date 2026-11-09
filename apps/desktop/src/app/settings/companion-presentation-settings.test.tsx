// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { VOICE_ORB_KEY } from '@/aro/design-axes'

import { CompanionPresentationSettings } from './companion-presentation-settings'

beforeEach(() => window.localStorage.clear())
afterEach(() => cleanup())

describe('Aro Companion presentation settings', () => {
  it('routes all voice engines through one Companion hub without enabling audio', () => {
    const onOpenVoiceSettings = vi.fn()
    render(<CompanionPresentationSettings onOpenVoiceSettings={onOpenVoiceSettings} />)
    for (const [button, page] of [
      ['Conversation', 'conversation'],
      ['Microphone & transcription', 'transcription'],
      ['Spoken replies', 'speech']
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: button }))
      expect(onOpenVoiceSettings).toHaveBeenLastCalledWith(page)
    }
    expect(localStorage.getItem(VOICE_ORB_KEY)).toBeNull()
  })

  it('keeps the existing legacy settings compatible without enabling the mic', () => {
    render(<CompanionPresentationSettings />)

    const toggle = screen.getByRole('switch', { name: 'Show voice control' })
    expect(toggle.getAttribute('data-state')).toBe('checked')

    fireEvent.click(toggle)
    expect(localStorage.getItem(VOICE_ORB_KEY)).toBe('false')
    expect(localStorage.getItem('hermes.desktop.voice.orb.visible')).toBe('false')
    expect(toggle.getAttribute('data-state')).toBe('unchecked')

    fireEvent.click(toggle)
    expect(localStorage.getItem(VOICE_ORB_KEY)).toBe('true')
    expect(localStorage.getItem('hermes.desktop.voice.orb.visible')).toBe('true')
  })

  it('responds to the existing voice-orb event from other app controls', () => {
    render(<CompanionPresentationSettings />)
    const toggle = screen.getByRole('switch', { name: 'Show voice control' })

    act(() => {
      localStorage.setItem(VOICE_ORB_KEY, 'false')
      window.dispatchEvent(new CustomEvent('conductor:voice:orb', { detail: false }))
    })
    expect(toggle.getAttribute('data-state')).toBe('unchecked')
  })
})
