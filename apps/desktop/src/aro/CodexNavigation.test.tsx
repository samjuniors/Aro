import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { CodexNavigation, CodexWindowToolbar } from './CodexNavigation'

afterEach(cleanup)

it('opens the application menu with the keyboard and dispatches fullscreen to the native bridge', async () => {
  const previous = window.hermesDesktop
  const toggleFullscreen = vi.fn()
  Object.defineProperty(window, 'hermesDesktop', {
    configurable: true,
    value: { ...previous, windowControls: { ...previous?.windowControls, toggleFullscreen } }
  })

  try {
    render(
      <MemoryRouter>
        <CodexWindowToolbar />
      </MemoryRouter>
    )

    const press = async (name: string, key: string) => {
      const item = await screen.findByRole('menuitem', { name })
      await act(async () => {
        item.focus()
        fireEvent.keyDown(item, { key })
      })
    }

    await press('Application menu', 'ArrowDown')
    await press('View', 'ArrowRight')
    const fullscreen = await screen.findByRole('menuitem', { name: 'Toggle full screen' })
    fireEvent.click(fullscreen)
    expect(toggleFullscreen).toHaveBeenCalledOnce()
    expect(screen.getByRole('menubar', { name: 'Application menu' })).toBeTruthy()
  } finally {
    Object.defineProperty(window, 'hermesDesktop', { configurable: true, value: previous })
  }
})

it('renders the navigation rail with Tabler icons and accessible labels', () => {
  render(
    <MemoryRouter initialEntries={['/']}>
      <CodexNavigation />
    </MemoryRouter>
  )

  const home = screen.getByRole('button', { name: 'Home' })
  expect(home).toBeTruthy()
  expect(home.querySelector('svg')).toBeTruthy()

  const chats = screen.getByRole('button', { name: 'Chats' })
  expect(chats).toBeTruthy()
  expect(chats.querySelector('svg')).toBeTruthy()

  const tasks = screen.getByRole('button', { name: 'Routines' })
  expect(tasks).toBeTruthy()

  const skills = screen.getByRole('button', { name: 'Skills and connectors' })
  expect(skills).toBeTruthy()

  const artifacts = screen.getByRole('button', { name: 'Artifacts' })
  expect(artifacts).toBeTruthy()

  const settings = screen.getByRole('button', { name: 'Settings' })
  expect(settings).toBeTruthy()
  expect(settings.querySelector('svg')).toBeTruthy()
})

it('has no Bots workspace switcher (OLYQA is a coding agent)', () => {
  render(
    <MemoryRouter>
      <CodexNavigation />
    </MemoryRouter>
  )
  expect(screen.queryByRole('button', { name: /Switch workspace mode/ })).toBeNull()
  cleanup()
})

it('renders window toolbar action buttons with modern icons and accessible labels', () => {
  render(
    <MemoryRouter>
      <CodexWindowToolbar />
    </MemoryRouter>
  )

  const back = screen.getByRole('button', { name: 'Back' })
  expect(back).toBeTruthy()
  expect(back.querySelector('svg')).toBeTruthy()

  const forward = screen.getByRole('button', { name: 'Forward' })
  expect(forward).toBeTruthy()
  expect(forward.querySelector('svg')).toBeTruthy()

  const sidebar = screen.getByRole('button', { name: 'Toggle sidebar' })
  expect(sidebar).toBeTruthy()
  expect(sidebar.querySelector('svg')).toBeTruthy()
})
