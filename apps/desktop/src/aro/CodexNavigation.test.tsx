import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { CodexWindowToolbar } from './CodexNavigation'

afterEach(cleanup)

it('opens the application menu with the keyboard and dispatches fullscreen to the native bridge', async () => {
  const previous = window.hermesDesktop
  const toggleFullscreen = vi.fn()
  Object.defineProperty(window, 'hermesDesktop', {
    configurable: true,
    value: { ...previous, windowControls: { ...previous?.windowControls, toggleFullscreen } }
  })

  try {
    render(<MemoryRouter><CodexWindowToolbar /></MemoryRouter>)
    const view = screen.getByRole('menuitem', { name: 'View' })
    await act(async () => {
      view.focus()
      fireEvent.keyDown(view, { key: 'ArrowDown' })
    })
    const fullscreen = await screen.findByRole('menuitem', { name: 'Toggle full screen' })
    fireEvent.click(fullscreen)
    expect(toggleFullscreen).toHaveBeenCalledOnce()
    expect(screen.getByRole('menubar', { name: 'Application menu' })).toBeTruthy()
  } finally {
    Object.defineProperty(window, 'hermesDesktop', { configurable: true, value: previous })
  }
})
