import { useStore } from '@nanostores/react'
import { useEffect } from 'react'

import { firstSessionTourSeen, showFirstSessionTour } from '@/lib/first-session-tour'
import { $desktopOnboarding } from '@/store/onboarding'
import { $gatewayState } from '@/store/session'

const START_DELAY_MS = 1500
const FEATURE_TIP_SELECTOR = '[data-slot="feature-tip"]'

/**
 * Starts the first-session tour once, after setup is finished and the app is
 * connected. It never moves focus or navigates (the engine only highlights), and
 * it waits while any setup overlay is up or a "New" feature tip is still open,
 * so the two never cover the same screen.
 */
export function FirstSessionTourHost() {
  const gateway = useStore($gatewayState)
  const onboarding = useStore($desktopOnboarding)
  const ready = gateway === 'open' && onboarding.configured === true && !onboarding.manual && !onboarding.requested

  useEffect(() => {
    if (!ready || firstSessionTourSeen()) {
      return
    }

    const timer = window.setInterval(() => {
      if (document.querySelector(FEATURE_TIP_SELECTOR)) {
        return
      }

      window.clearInterval(timer)
      void showFirstSessionTour()
    }, START_DELAY_MS)

    return () => window.clearInterval(timer)
  }, [ready])

  return null
}
