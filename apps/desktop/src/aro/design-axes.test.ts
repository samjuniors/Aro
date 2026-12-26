import { beforeEach, describe, expect, it } from 'vitest'

import {
  applyDesignAxes,
  DESIGN_AXIS_KEYS,
  getAmbientStarsEnabled,
  getDensity,
  getMergeStrategy,
  getMotion,
  getVoiceOrbVisible,
  setAmbientStarsEnabled,
  setDensity,
  setMergeStrategy,
  setMotion,
  setVoiceOrbVisible
} from './design-axes'

describe('Codex layout and independent appearance preferences', () => {
  beforeEach(() => window.localStorage.clear())

  it('ignores retired layouts without changing the selected palette, density or motion', () => {
    setDensity('compact')
    setMotion('reduced')

    for (const oldLayout of ['aro', 'claude', 'editorial', 'cursor', 'codex']) {
      localStorage.setItem('conductor.design', oldLayout)
      localStorage.setItem('conductor.design.syncTheme', 'true')
      localStorage.setItem('aro.theme', 'nord')
      applyDesignAxes()

      expect(document.documentElement.dataset.design).toBe('codex')
      expect(localStorage.getItem('aro.theme')).toBe('nord')
      expect(document.documentElement.dataset.density).toBe(getDensity())
      expect(document.documentElement.dataset.motion).toBe(getMotion())
      expect(localStorage.getItem(DESIGN_AXIS_KEYS.density)).toBe('compact')
      expect(localStorage.getItem(DESIGN_AXIS_KEYS.motion)).toBe('reduced')
    }
  })

  it('retains functional workspace preferences across the layout consolidation', () => {
    setVoiceOrbVisible(false)
    setMergeStrategy('squash')
    setAmbientStarsEnabled(false)
    applyDesignAxes()

    expect(getVoiceOrbVisible()).toBe(false)
    expect(localStorage.getItem('hermes.desktop.voice.orb.visible')).toBe('false')
    expect(getMergeStrategy()).toBe('squash')
    expect(getAmbientStarsEnabled()).toBe(false)
  })
})
