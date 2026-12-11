import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { $directRuntimeReady } from '@/adapters/runtime'
import { $preferredLocalTransport } from '@/store/aro-transport'
import { $desktopBoot, enterOfflineWorkspaceMode, failDesktopBoot } from '@/store/boot'

import { OfflineRuntimeBanner } from './offline-runtime-banner'

afterEach(() => {
  cleanup()
  $preferredLocalTransport.set('hermes-serve')
  $directRuntimeReady.set(false)
  $desktopBoot.set({
    error: null,
    fakeMode: false,
    message: 'ready',
    offlineMode: false,
    phase: 'renderer.ready',
    progress: 100,
    running: false,
    timestamp: Date.now(),
    visible: false
  })
})

describe('OfflineRuntimeBanner', () => {
  it('stays hidden during normal startup and when offlineMode is false', () => {
    failDesktopBoot('Broken virtual environment: pyvenv.cfg points to missing Python home')
    render(<OfflineRuntimeBanner />)
    expect(screen.queryByTestId('offline-runtime-banner')).toBeNull()
  })

  it('renders non-blocking offline status and reopens recovery on click', () => {
    failDesktopBoot('Broken virtual environment: pyvenv.cfg points to missing Python home')
    enterOfflineWorkspaceMode()

    render(<OfflineRuntimeBanner />)

    expect(screen.getByTestId('offline-runtime-banner')).toBeTruthy()
    expect(screen.getByText(/Offline workspace/i)).toBeTruthy()
    expect(screen.getByText(/virtual environment/i)).toBeTruthy()

    fireEvent.click(screen.getByTestId('offline-open-recovery'))
    expect($desktopBoot.get().offlineMode).toBe(false)
    expect($desktopBoot.get().visible).toBe(true)
  })

  it('hides while the native runtime serves the workspace and returns when it goes down', () => {
    failDesktopBoot('Broken virtual environment: pyvenv.cfg points to missing Python home')
    enterOfflineWorkspaceMode()
    $preferredLocalTransport.set('direct-stdio')
    $directRuntimeReady.set(true)

    render(<OfflineRuntimeBanner />)
    expect(screen.queryByTestId('offline-runtime-banner')).toBeNull()

    act(() => $directRuntimeReady.set(false))
    expect(screen.getByTestId('offline-runtime-banner')).toBeTruthy()

    // A ready native worker that is not the chosen transport does not serve chat.
    act(() => {
      $directRuntimeReady.set(true)
      $preferredLocalTransport.set('hermes-serve')
    })
    expect(screen.getByTestId('offline-runtime-banner')).toBeTruthy()
  })
})
