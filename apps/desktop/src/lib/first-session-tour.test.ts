import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  FIRST_SESSION_TOUR_KEY,
  firstSessionTourSeen,
  planFirstSessionTour,
  showFirstSessionTour
} from './first-session-tour'

const startTour = vi.fn(async () => undefined)

vi.mock('@/lib/tour', () => ({
  startTour: (...args: unknown[]) => (startTour as (...a: unknown[]) => unknown)(...args)
}))

describe('first-session tour', () => {
  afterEach(() => {
    window.localStorage.removeItem(FIRST_SESSION_TOUR_KEY)
    startTour.mockClear()
  })

  it('plans only the steps whose targets are visible, in order', () => {
    const steps = planFirstSessionTour(
      selector => selector.includes('composer-root') || selector.includes('right-pane-toggle')
    )

    expect(steps.map(step => step.selector)).toEqual(["[data-slot='composer-root']", '[data-tour="right-pane-toggle"]'])
    expect(steps.every(step => step.title && step.text)).toBe(true)
    expect(planFirstSessionTour(() => false)).toEqual([])
  })

  it('shows nothing when no target is on screen, and does not burn the one-time flag', async () => {
    expect(await showFirstSessionTour()).toBe(false)
    expect(firstSessionTourSeen()).toBe(false)
    expect(startTour).not.toHaveBeenCalled()
  })

  it('runs once, then only when forced', async () => {
    const composer = document.createElement('div')

    composer.dataset.slot = 'composer-root'
    composer.getBoundingClientRect = () => ({ height: 40, width: 200 }) as DOMRect
    document.body.append(composer)

    expect(await showFirstSessionTour()).toBe(true)
    expect(firstSessionTourSeen()).toBe(true)
    expect(await showFirstSessionTour()).toBe(false)
    expect(await showFirstSessionTour({ force: true })).toBe(true)
    expect(startTour).toHaveBeenCalledTimes(2)

    composer.remove()
  })
})
