import { computed } from 'nanostores'

import { $firstRunSetupVisible } from './first-run'
import { $desktopOnboarding } from './onboarding'
import { $onboardingSurfaces } from './onboarding-presence'

/**
 * True once setup and sign-in are out of the way. The main window mounts behind
 * the setup and sign-in screens, so hints and tips wait for this instead of
 * popping up over them.
 */
export const $onboardingSettled = computed(
  [$firstRunSetupVisible, $desktopOnboarding, $onboardingSurfaces],
  (firstRunSetup, onboarding, surfaces) =>
    !firstRunSetup &&
    (onboarding.configured === true || onboarding.firstRunSkipped) &&
    !onboarding.manual &&
    !onboarding.freeTierReady &&
    surfaces.size === 0
)
