import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { group } from '@/components/pane-shell/tree/model'
import { $layoutTree, isPaneVisible, setTreePaneHidden } from '@/components/pane-shell/tree/store'
import { stubMenuDomApis } from '@/test/jsdom'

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

  const tasks = screen.getByRole('button', { name: 'Scheduled tasks' })
  expect(tasks).toBeTruthy()

  const skills = screen.getByRole('button', { name: 'Skills and connectors' })
  expect(skills).toBeTruthy()

  const artifacts = screen.getByRole('button', { name: 'Artifacts' })
  expect(artifacts).toBeTruthy()

  const settings = screen.getByRole('button', { name: 'Settings' })
  expect(settings).toBeTruthy()
  expect(settings.querySelector('svg')).toBeTruthy()
})

it('restores a hidden Bots pane and switches back from the same rail by keyboard', async () => {
  stubMenuDomApis()
  const previousTree = $layoutTree.get()
  const botsPane = 'hermes-bots:pane'
  $layoutTree.set(group(['sessions', botsPane], { active: 'sessions', id: 'left' }))
  setTreePaneHidden(botsPane, true)

  async function chooseWorkspace(current: string, next: string) {
    const switcher = screen.getByRole('button', { name: `Switch workspace mode (${current})` })

    await act(async () => {
      switcher.focus()
      fireEvent.keyDown(switcher, { key: 'ArrowDown' })
    })

    const option = await screen.findByRole('menuitemradio', { name: next })
    act(() => {
      option.focus()
      fireEvent.keyDown(option, { key: 'Enter' })
    })
  }

  try {
    render(<MemoryRouter><CodexNavigation /></MemoryRouter>)
    await chooseWorkspace('Aro', 'Aro Bots')
    expect(isPaneVisible(botsPane)).toBe(true)

    await chooseWorkspace('Aro Bots', 'Aro')
    expect(isPaneVisible('sessions')).toBe(true)
    expect(isPaneVisible(botsPane)).toBe(false)
  } finally {
    cleanup()
    setTreePaneHidden(botsPane, false)
    $layoutTree.set(previousTree)
    localStorage.removeItem('aro.productMode')
  }
})

it('renders window toolbar action buttons with modern icons and titles', () => {
  render(
    <MemoryRouter>
      <CodexWindowToolbar />
    </MemoryRouter>
  )

  const back = screen.getByRole('button', { name: 'Back' })
  expect(back).toBeTruthy()
  expect(back.getAttribute('title')).toBe('Back')
  expect(back.querySelector('svg')).toBeTruthy()

  const forward = screen.getByRole('button', { name: 'Forward' })
  expect(forward).toBeTruthy()
  expect(forward.getAttribute('title')).toBe('Forward')
  expect(forward.querySelector('svg')).toBeTruthy()

  const sidebar = screen.getByRole('button', { name: 'Toggle sidebar' })
  expect(sidebar).toBeTruthy()
  expect(sidebar.getAttribute('title')).toBe('Toggle sidebar (Ctrl+B)')
  expect(sidebar.querySelector('svg')).toBeTruthy()
})
