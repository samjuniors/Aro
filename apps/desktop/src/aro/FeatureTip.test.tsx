import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { $firstRunSetupVisible } from '@/store/first-run'
import { $desktopOnboarding } from '@/store/onboarding'

import { FeatureTip } from './FeatureTip'

afterEach(cleanup)

const tip = () => (
  <FeatureTip id="test" text="Body" title="Tip title">
    <button type="button">anchor</button>
  </FeatureTip>
)

describe('FeatureTip', () => {
  beforeEach(() => {
    window.localStorage.clear()
    $firstRunSetupVisible.set(false)
    $desktopOnboarding.set({ ...$desktopOnboarding.get(), configured: true, manual: false, freeTierReady: false })
  })

  it('shows once setup and sign-in are done', () => {
    render(tip())
    expect(screen.queryByText('Tip title')).not.toBeNull()
  })

  it('stays hidden over the first-run setup screen, then appears', () => {
    $firstRunSetupVisible.set(true)
    render(tip())
    expect(screen.queryByText('Tip title')).toBeNull()
    act(() => $firstRunSetupVisible.set(false))
    expect(screen.queryByText('Tip title')).not.toBeNull()
  })

  it('gets out of the way without counting as seen', () => {
    const hideable = (hidden: boolean) => (
      <FeatureTip hidden={hidden} id="test" text="Body" title="Tip title">
        <button type="button">anchor</button>
      </FeatureTip>
    )

    const { rerender } = render(hideable(true))
    expect(screen.queryByText('Tip title')).toBeNull()
    rerender(hideable(false))
    expect(screen.queryByText('Tip title')).not.toBeNull()
  })

  it('stays hidden while no provider is configured', () => {
    $desktopOnboarding.set({ ...$desktopOnboarding.get(), configured: false, firstRunSkipped: false })
    render(tip())
    expect(screen.queryByText('Tip title')).toBeNull()
  })
})
