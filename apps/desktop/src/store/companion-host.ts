import { atom } from 'nanostores'

/**
 * A single presentational host for OLYQA Companion.
 *
 * The voice composer registers its host only while its visible control is
 * mounted. The existing floating pet backs off while that host is present;
 * when voice controls are hidden or the composer unmounts, the pet can still
 * render independently for users who chose it. No audio engine or pet gallery
 * state is changed by this presentation-only signal.
 */
export const $companionHostVisible = atom(false)


/**
 * One-shot, short-lived intent from a pet pop-out or other OLYQA surface to open
 * the Companion conversation panel. This only opens the UI; it NEVER starts
 * recording or grants permission to the microphone.
 */
export const $companionOpenRequest = atom(0)

export function requestCompanionPanel(): void {
  $companionOpenRequest.set(Date.now())
}

export function consumeCompanionPanelRequest(): void {
  $companionOpenRequest.set(0)
}
