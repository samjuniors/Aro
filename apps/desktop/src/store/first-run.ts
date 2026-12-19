import { atom } from 'nanostores'

/** True while first-run setup (welcome, install, or its failure) is on screen.
 * The boot recovery card stays hidden then: setup shows its own plain error. */
export const $firstRunSetupVisible = atom(false)
