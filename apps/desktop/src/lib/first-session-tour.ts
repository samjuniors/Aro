import { translateNow } from '@/i18n'
import { persistBoolean, storedBoolean } from '@/lib/storage'
import type { TourStep } from '@/lib/tour'

/** Global, not per-profile: it teaches the app, not a workspace. */
export const FIRST_SESSION_TOUR_KEY = 'aro.desktop.firstSessionTourSeen.v1'

interface TourPlanEntry {
  key: 'composer' | 'model' | 'workspace'
  side: NonNullable<TourStep['side']>
  /** Only an honest handle: the header's new-tab button means "New chat" once a session has started, so it is not a fallback. */
  selector: string
}

const PLAN: readonly TourPlanEntry[] = [
  { key: 'composer', selector: "[data-slot='composer-root']", side: 'top' },
  { key: 'model', selector: '[data-aro-model-control]', side: 'top' },
  { key: 'workspace', selector: '[data-tour="right-pane-toggle"]', side: 'bottom' }
]

/**
 * The tour's steps for whatever is on screen right now. A step whose target is
 * not visible (narrow window, hidden pane) is skipped rather than pointed at
 * nothing; an empty result means there is nothing honest to show.
 */
export function planFirstSessionTour(isVisible: (selector: string) => boolean): TourStep[] {
  return PLAN.filter(entry => isVisible(entry.selector)).map(entry => ({
    selector: entry.selector,
    side: entry.side,
    text: translateNow(`aroTour.${entry.key}Text`),
    title: translateNow(`aroTour.${entry.key}Title`)
  }))
}

const visibleInDom = (selector: string): boolean =>
  [...document.querySelectorAll(selector)].some(node => {
    const { height, width } = node.getBoundingClientRect()

    return width > 0 && height > 0 && !node.closest('[data-pane-hidden]')
  })

export const firstSessionTourSeen = (): boolean => storedBoolean(FIRST_SESSION_TOUR_KEY, false)

/**
 * Three non-blocking hints (composer, model, workspace). Marked seen when it
 * starts, so a dismissed or interrupted run never nags again; `force` (Help >
 * Replay tour) ignores the flag. Returns whether anything was shown.
 */
export async function showFirstSessionTour({ force = false }: { force?: boolean } = {}): Promise<boolean> {
  if (!force && firstSessionTourSeen()) {
    return false
  }

  const steps = planFirstSessionTour(visibleInDom)

  if (!steps.length) {
    return false
  }

  persistBoolean(FIRST_SESSION_TOUR_KEY, true)

  const { startTour } = await import('@/lib/tour')

  await startTour(steps)

  return true
}
