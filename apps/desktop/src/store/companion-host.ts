import { atom } from 'nanostores'

/**
 * A single presentational host for Aro Companion.
 *
 * The voice composer registers its host only while its visible control is
 * mounted. The existing floating pet backs off while that host is present;
 * when voice controls are hidden or the composer unmounts, the pet can still
 * render independently for users who chose it. No audio engine or pet gallery
 * state is changed by this presentation-only signal.
 */
export const $companionHostVisible = atom(false)
