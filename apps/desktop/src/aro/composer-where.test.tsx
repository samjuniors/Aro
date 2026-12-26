import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { $newConnectionKind } from '@/store/connection-registry-state'
import { $notifications } from '@/store/notifications'
import { $connection } from '@/store/session'

import { AroProjectPicker, AroRunsOn } from './composer-where'
import { $githubAccount, $githubRepos } from './github-connect'

const startTaskInFolder = vi.hoisted(() => vi.fn(async () => undefined))
const selectConnection = vi.hoisted(() => vi.fn())
vi.mock('@/store/connections', async original => ({
  ...(await original<object>()),
  refreshConnectionsRegistry: vi.fn(async () => null),
  selectConnection
}))
vi.mock('@/aro/new-task-folder', async original => ({ ...(await original<object>()), startTaskInFolder }))

afterEach(() => {
  cleanup()
  $newConnectionKind.set(null)
  delete (window as { hermesDesktop?: unknown }).hermesDesktop
})

const openRepositories = async () => {
  fireEvent.keyDown(document.querySelector('[data-aro-project-control]')!, { key: 'Enter' })
  fireEvent.keyDown(await screen.findByRole('menuitem', { name: 'Repositories' }), { key: 'ArrowRight' })
}

it('starts a GitHub repository on its own branch, without asking for a folder', async () => {
  const cloneRepository = vi.fn()

  const openGithubRepo = vi.fn(async () => ({ path: '/r/me/app/.worktrees/task-1', repoPath: '/r/me/app' }))

  ;(window as { hermesDesktop?: unknown }).hermesDesktop = {
    cloneRepository,
    githubRepos: async () => ({ ready: true, repos: [{ name: 'me/app', url: 'https://github.com/me/app.git' }] }),
    openGithubRepo
  }

  render(<AroProjectPicker disabled={false} />)
  await openRepositories()
  fireEvent.click(await screen.findByRole('menuitem', { name: 'me/app' }))

  await waitFor(() => expect(startTaskInFolder).toHaveBeenCalledWith('/r/me/app', '/r/me/app/.worktrees/task-1'))
  expect(openGithubRepo).toHaveBeenCalledWith('https://github.com/me/app.git')
  expect(cloneRepository).not.toHaveBeenCalled()
})

it('Connect GitHub signs in with a one-time code', async () => {
  let login: null | string = null

  const openExternal = vi.fn()

  ;(window as { hermesDesktop?: unknown }).hermesDesktop = {
    githubAccount: async () => ({ installed: true, login }),
    githubLogin: async () => ({ code: 'AB12-CD34', url: 'https://github.com/login/device' }),
    githubLoginDone: async () => {
      expect($notifications.get()[0]?.message).toContain('AB12-CD34')
      login = 'me'
    },
    githubRepos: async () => ({ ready: false, repos: [] }),
    openExternal
  }

  $githubRepos.set(null)
  render(<AroProjectPicker disabled={false} />)
  await openRepositories()
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Connect GitHub' }))

  await waitFor(() => expect($githubAccount.get()?.login).toBe('me'))
  expect(openExternal).toHaveBeenCalledWith('https://github.com/login/device')
})

it('Runs on opens the SSH form and offers no cloud that does not exist', async () => {
  render(
    <MemoryRouter>
      <AroRunsOn disabled={false} />
    </MemoryRouter>
  )
  fireEvent.keyDown(document.querySelector('[data-aro-runs-on]')!, { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Add SSH connection' }))

  expect($newConnectionKind.get()).toBe('ssh')
  expect(screen.queryByRole('menuitem', { name: 'Cloud' })).toBeNull()
})

it('Cloud asks GitHub once for the codespace permission, then starts the task there', async () => {
  const openCodespace = vi
    .fn()
    .mockRejectedValueOnce(new Error("Error invoking remote method 'hermes:codespace:open': Error: needs-codespace-scope"))
    .mockResolvedValue({ connectionId: 'me-app', path: '/workspaces/app/.worktrees/task-1', repoPath: '/workspaces/app' })

  const githubLogin = vi.fn(async () => ({ code: 'AB12-CD34', url: 'https://github.com/login/device' }))

  selectConnection.mockImplementation(async (connectionId: string) => {
    $connection.set({ connectionId, mode: 'remote' } as never)
  })
  $githubRepos.set({ ready: true, repos: [{ name: 'me/app', url: 'https://github.com/me/app.git' }] })
  ;(window as { hermesDesktop?: unknown }).hermesDesktop = {
    githubLogin,
    githubLoginDone: async () => undefined,
    githubRepos: async () => $githubRepos.get(),
    openCodespace,
    openExternal: vi.fn()
  }

  render(
    <MemoryRouter>
      <AroRunsOn disabled={false} />
    </MemoryRouter>
  )
  fireEvent.keyDown(document.querySelector('[data-aro-runs-on]')!, { key: 'Enter' })
  fireEvent.keyDown(await screen.findByRole('menuitem', { name: 'Cloud (GitHub Codespaces)' }), { key: 'ArrowRight' })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'me/app' }))

  await waitFor(() => expect(startTaskInFolder).toHaveBeenLastCalledWith('/workspaces/app', '/workspaces/app/.worktrees/task-1'))
  expect(githubLogin).toHaveBeenCalledExactlyOnceWith(true)
  expect(openCodespace).toHaveBeenCalledTimes(2)
  $connection.set(null)
})
