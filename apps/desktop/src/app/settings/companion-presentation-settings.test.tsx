// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { VOICE_ORB_KEY } from '@/aro/design-axes'
import { $companionAppearance, COMPANION_APPEARANCE_KEY } from '@/store/companion-appearance'

import { CompanionPresentationSettings } from './companion-presentation-settings'

beforeEach(() => {
  window.localStorage.clear()
  $companionAppearance.set('auto')
})
afterEach(() => {
  cleanup()
  $companionAppearance.set('auto')
})

describe('OLYQA Companion presentation settings', () => {
  it('offers original OLYQA Wisp, classic orb and Petdex without changing audio consent', () => {
    render(<CompanionPresentationSettings />)

    const wisp = screen.getByRole('radio', { name: 'OLYQA Wisp' })
    const orb = screen.getByRole('radio', { name: 'Classic orb' })
    const pet = screen.getByRole('radio', { name: 'My Petdex pet' })

    expect((screen.getByRole('radio', { name: 'Automatic' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(wisp)
    expect($companionAppearance.get()).toBe('wisp')
    expect(localStorage.getItem(COMPANION_APPEARANCE_KEY)).toBe('wisp')

    fireEvent.click(orb)
    expect($companionAppearance.get()).toBe('orb')

    fireEvent.click(pet)
    expect($companionAppearance.get()).toBe('pet')
    expect(screen.getByText(/No Petdex artwork is currently ready/)).toBeTruthy()
    expect(localStorage.getItem(VOICE_ORB_KEY)).toBeNull()
  })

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
