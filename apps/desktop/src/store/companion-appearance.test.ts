// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  $companionAppearance,
  COMPANION_APPEARANCE_KEY,
  readCompanionAppearance,
  resolveCompanionSkin,
  setCompanionAppearance
} from './companion-appearance'

beforeEach(() => {
  localStorage.clear()
  $companionAppearance.set('auto')
})

afterEach(() => {
  localStorage.clear()
  $companionAppearance.set('auto')
})

describe('OLYQA Companion appearance', () => {
  it('keeps existing Petdex visuals when a pet is installed and auto is selected', () => {
    expect(resolveCompanionSkin('auto', true)).toBe('pet')
    expect(resolveCompanionSkin('auto', false)).toBe('wisp')
  })

  it('supports explicit native Wisp and classic orb without changing pet ownership', () => {
    expect(resolveCompanionSkin('wisp', true)).toBe('wisp')
    expect(resolveCompanionSkin('orb', true)).toBe('orb')
    expect(resolveCompanionSkin('pet', true)).toBe('pet')
    expect(resolveCompanionSkin('pet', false)).toBe('wisp')
  })

  it('uses a namespaced presentation preference, with a safe default for invalid values', () => {
    localStorage.setItem(COMPANION_APPEARANCE_KEY, 'unknown')
    expect(readCompanionAppearance()).toBe('auto')
    localStorage.setItem(COMPANION_APPEARANCE_KEY, 'orb')
    expect(readCompanionAppearance()).toBe('orb')
  })

  it('updates companion appearance when another OLYQA window changes this device-local preference', () => {
    localStorage.setItem(COMPANION_APPEARANCE_KEY, 'orb')
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: COMPANION_APPEARANCE_KEY,
        newValue: 'orb'
      })
    )
    expect($companionAppearance.get()).toBe('orb')
  })

  it('updates the shared live preference without enabling voice or changing Petdex', () => {
    setCompanionAppearance('wisp')
    expect($companionAppearance.get()).toBe('wisp')
    expect(localStorage.getItem(COMPANION_APPEARANCE_KEY)).toBe('wisp')
    expect(localStorage.getItem('hermes.desktop.voice.orb.visible')).toBeNull()
    expect(localStorage.getItem('conductor.voice.orb')).toBeNull()
  })
})
