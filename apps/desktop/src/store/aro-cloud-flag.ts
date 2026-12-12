import { atom } from 'nanostores'

/**
 * Hidden switch for Aro Cloud (sign-in and the gateway route).
 *
 * Aro is local-first: an installed build shows no Aro Cloud surface unless it
 * was launched with `--aro-cloud`. Development builds always show it.
 */
export const $aroCloudEnabled = atom<boolean>(
  typeof window !== 'undefined' && window.hermesDesktop?.aroCloudEnabled === true
)
