import { atom } from 'nanostores'

/**
 * Device-local presentational choice only. It never changes the selected
 * coding agent, Petdex installation, audio engine or microphone permission.
 *
 * "auto" deliberately keeps upgraded Petdex users on their selected pet,
 * while new installs see OLYQA's own silver Wisp instead of a second mascot.
 */
export const COMPANION_APPEARANCE_KEY = 'aro.companion.appearance'

export const COMPANION_APPEARANCES = ['auto', 'wisp', 'orb', 'pet'] as const
export type CompanionAppearance = (typeof COMPANION_APPEARANCES)[number]
export type ResolvedCompanionSkin = 'wisp' | 'orb' | 'pet'

const validAppearance = (value: unknown): value is CompanionAppearance =>
  COMPANION_APPEARANCES.some(option => option === value)

export function readCompanionAppearance(): CompanionAppearance {
  try {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem(COMPANION_APPEARANCE_KEY)

      if (validAppearance(stored)) {
        return stored
      }
    }
  } catch {
    // Storage is optional; the in-memory choice still works.
  }

  return 'auto'
}

export const $companionAppearance = atom<CompanionAppearance>(readCompanionAppearance())

// The Companion can be shown in multiple app windows. Browser storage events
// keep the choice consistent without touching any voice or pet engine state.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === COMPANION_APPEARANCE_KEY || event.key === null) {
      $companionAppearance.set(readCompanionAppearance())
    }
  })
}

export function setCompanionAppearance(appearance: CompanionAppearance): void {
  $companionAppearance.set(appearance)

  try {
    window.localStorage.setItem(COMPANION_APPEARANCE_KEY, appearance)
  } catch {
    // Keep the live setting functional even when persistence is denied.
  }
}

/** In particular, a missing pet pack never leaves a blank or broken avatar. */
export function resolveCompanionSkin(
  appearance: CompanionAppearance,
  installedPetReady: boolean
): ResolvedCompanionSkin {
  switch (appearance) {
    case 'orb':
      return 'orb'

    case 'wisp':
      return 'wisp'

    case 'pet':

    case 'auto':
      return installedPetReady ? 'pet' : 'wisp'
  }
}
