import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { $newConnectionKind } from '@/store/connection-registry-state'

import { AroProjectPicker, AroRunsOn } from './composer-where'

const startTaskInFolder = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@/aro/new-task-folder', async original => ({ ...(await original<object>()), startTaskInFolder }))

afterEach(() => {
  cleanup()
  $newConnectionKind.set(null)
  delete (window as { hermesDesktop?: unknown }).hermesDesktop
})

it('lists the GitHub account under Repositories and starts the task in the clone', async () => {
  const cloneRepository = vi.fn(async () => ({ path: '/code/app', repositoryName: 'app' }))

  ;(window as { hermesDesktop?: unknown }).hermesDesktop = {
    cloneRepository,
    githubRepos: async () => ({ ready: true, repos: [{ name: 'me/app', url: 'https://github.com/me/app.git' }] })
  }

  render(<AroProjectPicker disabled={false} />)
  fireEvent.keyDown(document.querySelector('[data-aro-project-control]')!, { key: 'Enter' })
  fireEvent.keyDown(await screen.findByRole('menuitem', { name: 'Repositories' }), { key: 'ArrowRight' })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'me/app' }))

  await waitFor(() => expect(startTaskInFolder).toHaveBeenCalledWith('/code/app'))
  expect(cloneRepository).toHaveBeenCalledWith('https://github.com/me/app.git')
})

it('offers Cloud under Runs on and opens its setup form', async () => {
  render(
    <MemoryRouter>
      <AroRunsOn disabled={false} />
    </MemoryRouter>
  )
  fireEvent.keyDown(document.querySelector('[data-aro-runs-on]')!, { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Cloud' }))

  expect($newConnectionKind.get()).toBe('cloud')
})
