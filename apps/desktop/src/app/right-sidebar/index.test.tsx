import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $activeTreeGroup, $layoutTree } from '@/components/pane-shell/tree/store'
import type { HermesReadDirResult } from '@/global'
import { $visiblePreviewTabs } from '@/store/preview'
import { $connection, $selectedStoredSessionId, $sessions, $workspaceCwdOwner, setCurrentCwd } from '@/store/session'
import { $sessionTiles } from '@/store/session-states'

import { resetProjectTreeState } from './files/use-project-tree'
import { $rightSidebarSection, openWorkspaceTab, setRightSidebarSection } from './store'
import { $terminals } from './terminal/terminals'

import { RightSidebarPane } from './index'

const readDir = vi.fn<(path: string) => Promise<HermesReadDirResult>>()
const repoStatus = vi.fn<(cwd: string) => Promise<null>>()

function installBridge() {
  ;(
    window as unknown as { hermesDesktop: { git: { repoStatus: typeof repoStatus }; readDir: typeof readDir } }
  ).hermesDesktop = {
    git: { repoStatus },
    readDir
  }
}

async function openRefresh() {
  fireEvent.keyDown(await screen.findByRole('button', { name: 'Panel options' }), { key: 'Enter' })

  return screen.findByRole('menuitem', { name: 'Refresh workspace' })
}

describe('RightSidebarPane', () => {
  beforeEach(() => {
    $connection.set(null)
    $selectedStoredSessionId.set(null)
    $workspaceCwdOwner.set(null)
    resetProjectTreeState()
    readDir.mockReset()
    readDir.mockResolvedValue({ entries: [{ isDirectory: false, name: 'README.md', path: '/repo/README.md' }] })
    repoStatus.mockReset()
    repoStatus.mockResolvedValue(null)
    installBridge()
  })

  afterEach(() => {
    cleanup()
    $connection.set(null)
    $selectedStoredSessionId.set(null)
    $workspaceCwdOwner.set(null)
    setCurrentCwd('')
    resetProjectTreeState()
    delete (window as unknown as { hermesDesktop?: unknown }).hermesDesktop
  })

  it('renders the tree whenever the session has a working dir (repo or not) — no picker', async () => {
    setCurrentCwd('/repo')

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const refresh = await openRefresh()

    readDir.mockClear()
    fireEvent.click(refresh)
    await waitFor(() => expect(readDir).toHaveBeenCalledWith('/repo'))

    // The freeform folder picker is retired.
    expect(screen.queryByRole('button', { name: 'Open folder' })).toBeNull()
  })

  it('does not read a retained cwd while it belongs to a previous session', async () => {
    $selectedStoredSessionId.set('new-session')
    $workspaceCwdOwner.set('previous-session')
    setCurrentCwd('/home/doug/default-profile-workspace')

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Refresh tree' })).toBeNull())
    expect(readDir).not.toHaveBeenCalled()
  })

  it('shows no tree for a detached chat (no working dir)', async () => {
    setCurrentCwd('')

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Refresh tree' })).toBeNull())
    expect(readDir).not.toHaveBeenCalled()
  })

  it('keeps the Files section mounted safely as a workspace appears and disappears', async () => {
    setRightSidebarSection('files')
    setCurrentCwd('')

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    expect(await screen.findByRole('button', { name: 'Open folder' })).toBeTruthy()

    act(() => setCurrentCwd('/repo'))
    expect(await screen.findByPlaceholderText('Filter files in workspace…')).toBeTruthy()

    act(() => setCurrentCwd(''))
    expect(await screen.findByRole('button', { name: 'Open folder' })).toBeTruthy()
  })

  it('reads the focused tile workspace cwd when a tile tab is focused', async () => {
    $selectedStoredSessionId.set('main-session')
    $workspaceCwdOwner.set('main-session')
    setCurrentCwd('/repo-main')

    $sessions.set([{ cwd: '/repo-tile', id: 'tile-session' } as any])
    $sessionTiles.set([{ storedSessionId: 'tile-session', runtimeId: 'rt-tile', workspaceMode: 'sessions' } as any])
    $layoutTree.set({
      id: 'grp-1',
      type: 'group',
      panes: ['session-tile:tile-session'],
      active: 'session-tile:tile-session'
    } as any)
    $activeTreeGroup.set('grp-1')

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const refresh = await openRefresh()
    readDir.mockClear()
    repoStatus.mockClear()
    fireEvent.click(refresh)
    await waitFor(() => {
      expect(readDir).toHaveBeenCalledWith('/repo-tile')
      expect(repoStatus).toHaveBeenCalledWith('/repo-tile')
    })
  })

  it('keeps the focused tile workspace cwd even when clicking into the sidebar group', async () => {
    $selectedStoredSessionId.set('main-session')
    $workspaceCwdOwner.set('main-session')
    setCurrentCwd('/repo-main')

    $sessions.set([{ cwd: '/repo-tile', id: 'tile-session' } as any])
    $sessionTiles.set([{ storedSessionId: 'tile-session', runtimeId: 'rt-tile', workspaceMode: 'sessions' } as any])
    $layoutTree.set({
      id: 'grp-main',
      type: 'group',
      panes: ['workspace', 'session-tile:tile-session'],
      active: 'session-tile:tile-session'
    } as any)
    // User clicks into the files sidebar group:
    $activeTreeGroup.set('grp-files')

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const refresh = await openRefresh()
    readDir.mockClear()
    repoStatus.mockClear()
    fireEvent.click(refresh)
    await waitFor(() => {
      expect(readDir).toHaveBeenCalledWith('/repo-tile')
      expect(repoStatus).toHaveBeenCalledWith('/repo-tile')
    })
  })

  it('renders active New tab tab shape when on launchpad and morphs when an option is selected', async () => {
    act(() => setRightSidebarSection('launchpad'))

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    // Should display the active New tab tab shape in tabstrip
    const newTabButton = screen.getByRole('button', { name: 'New tab' })
    expect(newTabButton).toBeDefined()
    expect(screen.getByRole('button', { name: 'Close new tab' })).toBeDefined()

    // The '+' add-tab menu is always offered, launchpad or not
    expect(screen.getByRole('button', { name: 'New tab · Open Launchpad' })).toBeDefined()

    // When an option like 'fleet' is opened, the active tab morphs to Fleet
    act(() => openWorkspaceTab('fleet'))
    expect(screen.getByRole('button', { name: 'Fleet' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'New tab · Open Launchpad' })).toBeDefined()
  })

  it('renders FleetSection when section is fleet', async () => {
    act(() => setRightSidebarSection('fleet'))

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    expect(screen.getByText('No subagents running')).toBeDefined()
  })

  it('opens the real browser page from the + menu, not a panel section', async () => {
    act(() => openWorkspaceTab('files'))
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    fireEvent.keyDown(document.querySelector('[data-aro-add-tab]')!, { key: 'Enter' })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Browser' }))

    expect($visiblePreviewTabs.get().some(tab => tab.target.kind === 'url')).toBe(true)
    expect($rightSidebarSection.get()).toBe('files')
  })

  it('adds another shell when Terminal is added while its tab is open', async () => {
    $terminals.set([])
    act(() => openWorkspaceTab('terminal'))
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)
    expect($terminals.get()).toHaveLength(1)

    fireEvent.keyDown(document.querySelector('[data-aro-add-tab]')!, { key: 'Enter' })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Terminal' }))

    expect($terminals.get()).toHaveLength(2)
    $terminals.set([])
  })

  it('filters files inside open folders by name and says when nothing matches', async () => {
    setRightSidebarSection('files')
    setCurrentCwd('/repo')
    readDir.mockImplementation(async path => ({
      entries:
        path === '/repo'
          ? [
              { isDirectory: true, name: 'src', path: '/repo/src' },
              { isDirectory: false, name: 'README.md', path: '/repo/README.md' }
            ]
          : [{ isDirectory: false, name: 'needle.ts', path: '/repo/src/needle.ts' }]
    }))

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const filter = await screen.findByRole('textbox', { name: 'Filter files in workspace…' })

    // "repo" is only in the absolute path, so it matches no file name.
    fireEvent.change(filter, { target: { value: 'repo' } })
    expect(await screen.findByText('No files match this filter.')).toBeTruthy()

    fireEvent.change(filter, { target: { value: 'README' } })
    await waitFor(() => expect(screen.queryByText('No files match this filter.')).toBeNull())
  })
})
