// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { showFirstSessionTour } from '@/lib/first-session-tour'
import { $desktopOnboarding } from '@/store/onboarding'
import { $gatewayState } from '@/store/session'

import { FirstSessionTourHost } from './first-session-tour-host'

vi.mock('@/lib/first-session-tour', () => ({
  firstSessionTourSeen: vi.fn(() => false),
  showFirstSessionTour: vi.fn(async () => true)
}))

beforeEach(() => {
  vi.useFakeTimers()
  $gatewayState.set('open' as never)
  $desktopOnboarding.set({ ...$desktopOnboarding.get(), configured: true, manual: false, requested: false })
})

afterEach(() => {
  cleanup()
  window.document.body.innerHTML = ''
  vi.useRealTimers()
  vi.clearAllMocks()
})

it('waits for an open "New" feature tip to close before starting the tour', async () => {
  const tip = window.document.createElement('div')
  tip.dataset.slot = 'feature-tip'
  window.document.body.append(tip)

  render(<FirstSessionTourHost />)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(4_000)
  })
  expect(showFirstSessionTour).not.toHaveBeenCalled()

  tip.remove()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1_600)
  })
  expect(showFirstSessionTour).toHaveBeenCalledTimes(1)

  await act(async () => {
    await vi.advanceTimersByTimeAsync(5_000)
  })
  expect(showFirstSessionTour).toHaveBeenCalledTimes(1)
})
