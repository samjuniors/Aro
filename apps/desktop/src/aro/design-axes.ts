/** Codex layout and independent workspace appearance preferences. */

export const DENSITY_VALUES = ['comfortable', 'compact'] as const
export type Density = (typeof DENSITY_VALUES)[number]

export const MOTION_VALUES = ['system', 'reduced'] as const
export type Motion = (typeof MOTION_VALUES)[number]

/** Existing appearance preference keys remain stable across the layout consolidation. */
export const DESIGN_AXIS_KEYS = {
  density: 'conductor.density',
  motion: 'conductor.motion'
} as const

const DEFAULT_DENSITY: Density = 'comfortable'
const DEFAULT_MOTION: Motion = 'system'

const readPref = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

const writePref = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // storage unavailable — the axis just stops persisting
  }
}

const oneOf = <T extends string>(allowed: readonly T[], fallback: T, raw: string | null): T =>
  raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback

export function getDensity(): Density {
  return oneOf(DENSITY_VALUES, DEFAULT_DENSITY, readPref(DESIGN_AXIS_KEYS.density))
}

export function getMotion(): Motion {
  return oneOf(MOTION_VALUES, DEFAULT_MOTION, readPref(DESIGN_AXIS_KEYS.motion))
}

/** Apply the single Codex layout while retaining independent density and motion preferences. */
export function applyDesignAxes(root: HTMLElement = document.documentElement): void {
  root.dataset.design = 'codex'
  root.dataset.density = getDensity()
  root.dataset.motion = getMotion()
}

export function setDensity(density: Density): void {
  writePref(DESIGN_AXIS_KEYS.density, density)
  document.documentElement.dataset.density = density
}

export function setMotion(motion: Motion): void {
  writePref(DESIGN_AXIS_KEYS.motion, motion)
  document.documentElement.dataset.motion = motion
}

export const VOICE_ORB_KEY = 'conductor.voice.orb'

export function getVoiceOrbVisible(): boolean {
  const stored = readPref(VOICE_ORB_KEY)

  if (stored !== null) {
    return stored !== 'false'
  }

  try {
    const hermesVal = window.localStorage.getItem('hermes.desktop.voice.orb.visible')

    if (hermesVal !== null) {
      return hermesVal !== 'false'
    }
  } catch {
    // storage error
  }

  return true
}

export function setVoiceOrbVisible(visible: boolean): void {
  writePref(VOICE_ORB_KEY, visible ? 'true' : 'false')

  try {
    window.localStorage.setItem('hermes.desktop.voice.orb.visible', visible ? 'true' : 'false')
  } catch {
    // storage error
  }

  window.dispatchEvent(new CustomEvent('conductor:voice:orb', { detail: visible }))
}

export const MERGE_STRATEGY_KEY = 'conductor.pref.merge'
export const MERGE_STRATEGIES = ['merge', 'rebase', 'squash'] as const
export type MergeStrategy = (typeof MERGE_STRATEGIES)[number]

export function getMergeStrategy(): MergeStrategy {
  return oneOf(MERGE_STRATEGIES, 'merge', readPref(MERGE_STRATEGY_KEY))
}

export function setMergeStrategy(strategy: MergeStrategy): void {
  writePref(MERGE_STRATEGY_KEY, strategy)
}

export const AMBIENT_STARS_KEY = 'conductor.ambient.stars'

export function getAmbientStarsEnabled(): boolean {
  const stored = readPref(AMBIENT_STARS_KEY)

  if (stored !== null) {
    return stored !== 'false'
  }

  return true
}

export function setAmbientStarsEnabled(enabled: boolean): void {
  writePref(AMBIENT_STARS_KEY, enabled ? 'true' : 'false')
  window.dispatchEvent(new CustomEvent('conductor:ambient:stars', { detail: enabled }))
}

