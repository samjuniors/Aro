import { atom } from 'nanostores'

/**
 * Hidden switch for OLYQA Cloud (sign-in and the gateway route).
 *
 * OLYQA is local-first: an installed build shows no OLYQA Cloud surface unless it
 * was launched with `--aro-cloud`. Development builds always show it.
 */
export const $aroCloudEnabled = atom<boolean>(
  typeof window !== 'undefined' && window.hermesDesktop?.aroCloudEnabled === true
)
