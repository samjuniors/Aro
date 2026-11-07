import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $desktopBoot } from '@/store/boot'
import { $gatewaySwitching } from '@/store/gateway-switch'
import { $desktopOnboarding } from '@/store/onboarding'
import { setGatewayState } from '@/store/session'

import { BootFailureOverlay } from './boot-failure-overlay'
import { GatewayConnectingOverlay } from './gateway-connecting-overlay'
import { AroStartupMark } from './startup/aro-startup-mark'

function resetStores() {
  setGatewayState('idle')
  $gatewaySwitching.set(false)
  $desktopBoot.set({
    error: null,
    fakeMode: false,
    message: 'ready',
    phase: 'renderer.ready',
    progress: 100,
    running: false,
    timestamp: Date.now(),
    visible: false
  })
  $desktopOnboarding.set({
    configured: true,
    flow: { status: 'idle' },
    mode: 'oauth',
    providers: null,
    reason: null,
    requested: false,
    firstRunSkipped: false,
    manual: false,
    localEndpoint: false,
    freeTierReady: false
  })
}

beforeEach(resetStores)
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const isConnectingShown = () =>
  Boolean(
    screen.queryByRole('status', { name: /loading aro/i }) ||
      document.querySelector('[data-slot="gateway-connecting-overlay"]')
  )

const isRecoveryShown = () =>
  Boolean(screen.queryByText(/use local gateway/i) || screen.queryByText(/retry/i) || screen.queryByText(/sign in/i))

describe('connecting overlay vs recovery surface', () => {
  it('post-boot socket drops do not re-cover the app with the initial CONNECTING overlay', async () => {
    // 1. Initial boot succeeded: gateway opened, boot completed (no error).
    setGatewayState('open')

    let rerender!: (ui: React.ReactElement) => void
    await act(async () => {
      const result = render(
        <>
          <GatewayConnectingOverlay />
          <BootFailureOverlay />
        </>
      )

      rerender = result.rerender
    })

    expect(isConnectingShown()).toBe(false)

    // 2. The remote VPS socket drops (sleep/wake, remote restart, network).
    //    bootCompleted is true, so useGatewayBoot routes this through
    //    scheduleReconnect() — boot.error stays NULL.
    await act(async () => {
      setGatewayState('closed')
      rerender!(
        <>
          <GatewayConnectingOverlay />
          <BootFailureOverlay />
        </>
      )
    })

    // The initial-boot connecting overlay stays out of the way, so settings and
    // the composer remain reachable during the reconnect loop.
    expect(isConnectingShown()).toBe(false)
    expect(isRecoveryShown()).toBe(false)

    // 3. Reconnect loops against the dead remote: gatewayState bounces closed
    //    → error → closed. Until the escalation path sets boot.error, the app
    //    remains usable instead of modal-blocked.
    await act(async () => {
      setGatewayState('error')
      rerender!(
        <>
          <GatewayConnectingOverlay />
          <BootFailureOverlay />
        </>
      )
    })
    expect($desktopBoot.get().error).toBeNull()
    expect(isConnectingShown()).toBe(false)
    expect(isRecoveryShown()).toBe(false)
  })

  it('soft gateway switch keeps the shell — no fullscreen CONNECTING', async () => {
    setGatewayState('open')

    const { rerender } = render(
      <>
        <GatewayConnectingOverlay />
        <BootFailureOverlay />
      </>
    )

    await act(async () => {
      $gatewaySwitching.set(true)
      $desktopBoot.set({
        ...$desktopBoot.get(),
        running: true,
        visible: true,
        progress: 4,
        error: null
      })
      setGatewayState('closed')
      rerender(
        <>
          <GatewayConnectingOverlay />
          <BootFailureOverlay />
        </>
      )
    })

    expect(isConnectingShown()).toBe(false)
    expect(isRecoveryShown()).toBe(false)
  })

  it('FIX: confirmed reauth boot.error still surfaces the recovery overlay (not CONNECTING)', async () => {
    // Transport blips no longer set boot.error (toast + background retry).
    // Confirmed OAuth reauth still does — and that recovery surface must win
    // over any residual connecting state so Sign-in / Gateway settings stay reachable.
    setGatewayState('error')
    $desktopBoot.set({
      ...$desktopBoot.get(),
      error: 'Your remote gateway session has expired. Sign in again.',
      running: false,
      visible: true
    })

    await act(async () => {
      render(
        <>
          <GatewayConnectingOverlay />
          <BootFailureOverlay />
        </>
      )
    })

    // Escape hatch is reachable; the connecting overlay bows out.
    expect(isRecoveryShown()).toBe(true)
    expect(screen.getByRole('button', { name: /gateway settings/i })).toBeTruthy()
    expect(isConnectingShown()).toBe(false)
  })

  it('cold application startup shows the premium startup screen with satin silver ribbon mark and no loading text', async () => {
    // Cold boot state: running, initial progress, gateway idle
    $desktopBoot.set({
      error: null,
      fakeMode: false,
      message: 'starting',
      phase: 'renderer.init',
      progress: 10,
      running: true,
      timestamp: Date.now(),
      visible: true
    })
    setGatewayState('idle')

    await act(async () => {
      render(<GatewayConnectingOverlay />)
    })

    // Premium startup screen is mounted and accessible
    expect(isConnectingShown()).toBe(true)
    expect(screen.getByRole('status', { name: /loading aro/i })).toBeTruthy()

    // Canonical ribbon mark is rendered
    const mark = document.querySelector('[data-slot="aro-startup-mark"]')
    expect(mark).toBeTruthy()

    // Exceptionally minimal: no progress bar, percentage, spinner or ordinary startup text
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.queryByText(/%/)).toBeNull()
    expect(screen.queryByText(/CONNECTING/i)).toBeNull()
    expect(screen.queryByText(/starting/i)).toBeNull()
  })

  it('transition to workspace: fades out and unmounts once gateway state opens', async () => {
    vi.useFakeTimers()

    $desktopBoot.set({
      error: null,
      fakeMode: false,
      message: 'starting',
      phase: 'renderer.init',
      progress: 50,
      running: true,
      timestamp: Date.now(),
      visible: true
    })
    setGatewayState('idle')

    let rerender!: (ui: React.ReactElement) => void
    await act(async () => {
      const result = render(<GatewayConnectingOverlay />)
      rerender = result.rerender
    })

    expect(isConnectingShown()).toBe(true)

    // Gateway opens — exit choreography kicks off
    await act(async () => {
      setGatewayState('open')
      rerender(<GatewayConnectingOverlay />)
    })

    // During fade-out (280ms duration)
    const overlay = document.querySelector('[data-slot="gateway-connecting-overlay"]')
    expect(overlay?.className).toContain('opacity-0')
    expect(overlay?.className).toContain('pointer-events-none')

    // Advance timers past fade-out duration
    await act(async () => {
      vi.advanceTimersByTime(300)
    })

    // Now completely unmounted from the DOM
    expect(isConnectingShown()).toBe(false)
  })
})

describe('AroStartupMark', () => {
  it('renders standalone satin-silver ribbon with canonical SVG geometry', () => {
    const { container } = render(<AroStartupMark size={132} />)

    const svg = container.querySelector('svg[data-slot="aro-startup-mark"]')
    expect(svg).toBeTruthy()
    expect(svg?.getAttribute('width')).toBe('132')
    expect(svg?.getAttribute('height')).toBe('132')
    expect(svg?.getAttribute('viewBox')).toBe('0 0 32 32')
    expect(svg?.getAttribute('role')).toBe('presentation')
    expect(svg?.getAttribute('aria-hidden')).toBe('true')

    // Base ribbon path exists
    const paths = container.querySelectorAll('path')
    expect(paths.length).toBeGreaterThanOrEqual(1)

    // Satin gradient stop colors from brand canonical assets/aro-mark.svg
    const satinStops = container.querySelectorAll('defs stop')
    expect(satinStops.length).toBeGreaterThanOrEqual(5)
    expect(satinStops[0].getAttribute('stop-color')).toBe('#F7F8FA')
  })

  it('renders subtle silver shimmer light sweep when animated', () => {
    const { container } = render(<AroStartupMark animated={true} />)

    const shimmerRect = container.querySelector('.aro-startup-mark-shimmer')
    expect(shimmerRect).toBeTruthy()

    // Shimmer is strictly clipped to the ribbon mask
    const maskedGroup = container.querySelector('g[mask^="url(#aro-mask-"]')
    expect(maskedGroup).toBeTruthy()
    expect(maskedGroup?.contains(shimmerRect)).toBe(true)
  })

  it('omits shimmer animation layer when animated is false', () => {
    const { container } = render(<AroStartupMark animated={false} />)

    const shimmerRect = container.querySelector('.aro-startup-mark-shimmer')
    expect(shimmerRect).toBeNull()

    // Base satin silver mark is still rendered
    const baseRibbon = container.querySelector('path[fill^="url(#aro-satin-"]')
    expect(baseRibbon).toBeTruthy()
  })

  it('supports custom size and responsive classNames', () => {
    const { container } = render(
      <AroStartupMark className="w-28 sm:w-32 md:w-36 h-auto" size={140} />
    )

    const svg = container.querySelector('svg[data-slot="aro-startup-mark"]')
    expect(svg?.getAttribute('width')).toBe('140')
    expect(svg?.getAttribute('class')).toContain('w-28 sm:w-32 md:w-36')
  })

  it('generates distinct IDs for multiple rendered instances without collision', () => {
    const { container } = render(
      <div>
        <AroStartupMark size={64} />
        <AroStartupMark size={64} />
      </div>
    )

    const svgs = container.querySelectorAll('svg[data-slot="aro-startup-mark"]')
    expect(svgs.length).toBe(2)

    const satinGradients = Array.from(container.querySelectorAll('*')).filter(el =>
      el.tagName.toLowerCase() === 'lineargradient' && el.id.startsWith('aro-satin-')
    )
    expect(satinGradients.length).toBe(2)
    expect(satinGradients[0].getAttribute('id')).not.toBe(satinGradients[1].getAttribute('id'))
  })
})
