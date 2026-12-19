import { atom } from 'nanostores'

/**
 * Feature-flag gate for every local-models surface in the GUI.
 *
 * Electron resolves it (electron/feature-flags.ts): on for every platform,
 * because OLYQA is local-first. It stays a flag so tests and older preloads can
 * turn the surfaces off.
 */
export const $localModelsEnabled = atom<boolean>(
  typeof window !== 'undefined' && window.hermesDesktop?.localModelsEnabled === true
)
