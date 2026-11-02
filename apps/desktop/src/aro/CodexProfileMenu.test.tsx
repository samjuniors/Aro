import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { atom } from 'nanostores'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { $activeGatewayProfile } from '@/store/profile'

import { CodexProfileMenu } from './CodexProfileMenu'

const { selectProfile } = vi.hoisted(() => ({ selectProfile: vi.fn() }))

vi.mock('@/store/profile', async importOriginal => ({
  ...(await importOriginal()),
  $activeGatewayProfile: atom('research'),
  $profiles: atom([
    { name: 'default', is_default: true },
    { name: 'research', display_name: 'Research' }
  ]),
  selectProfile
}))

afterEach(cleanup)

function Location() {
  const location = useLocation()

  return (
    <output aria-label="Current route">
      {location.pathname}
      {location.search}
    </output>
  )
}

it('opens profile actions without changing profile and navigates to the real settings page', async () => {
  render(
    <MemoryRouter>
      <CodexProfileMenu />
      <Location />
    </MemoryRouter>
  )

  await act(async () => {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open profile menu: Research' }), {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse'
    })
  })
  const settings = await screen.findByRole('menuitem', { name: 'Settings' })
  expect($activeGatewayProfile.get()).toBe('research')
  fireEvent.click(settings)
  expect(screen.getByRole('status', { name: 'Current route' }).textContent).toBe('/settings')
  expect($activeGatewayProfile.get()).toBe('research')
})

it('keeps profile switching reachable from the Codex avatar through the shared picker', async () => {
  render(
    <MemoryRouter>
      <CodexProfileMenu />
    </MemoryRouter>
  )

  await act(async () => {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open profile menu: Research' }), {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse'
    })
  })
  const target = await screen.findByRole('menuitemradio', { name: 'default' })
  fireEvent.click(target)
  expect(selectProfile).toHaveBeenCalledWith('default')
})
