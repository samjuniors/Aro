import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $desktopBoot } from '@/store/boot'
import { $gatewaySwitching } from '@/store/gateway-switch'
import { $desktopOnboarding } from '@/store/onboarding'
import { setGatewayState } from '@/store/session'

import { BootFailureOverlay } from './boot-failure-overlay'
import { GatewayConnectingOverlay } from './gateway-connecting-overlay'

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
    screen.queryByRole('status', { name: /loading olyqa/i }) ||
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

  it('cold application startup shows the premium startup screen with the OLYQA mark and no loading text', async () => {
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
    expect(screen.getByRole('status', { name: /loading olyqa/i })).toBeTruthy()

    // Canonical OLYQA mark is rendered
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
