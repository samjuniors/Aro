import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PaneVisibleContext } from '@/components/pane-shell/pane-visibility'
import { $activeTreeGroup, $layoutTree } from '@/components/pane-shell/tree/store'
import type { HermesReadDirResult } from '@/global'
import { $visiblePreviewTabs } from '@/store/preview'
import { $connection, $selectedStoredSessionId, $sessions, $workspaceCwdOwner, setCurrentCwd } from '@/store/session'
import { $sessionTiles } from '@/store/session-states'

import { $titlebarPanelSlot } from '../shell/titlebar-slots'

import { resetProjectTreeState } from './files/use-project-tree'
import { $rightSidebarSection, openWorkspaceTab, setRightSidebarSection } from './store'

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

    const refresh = await screen.findByRole('button', { name: 'Refresh workspace' })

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
    expect(await screen.findByRole('button', { name: 'Refresh workspace' })).toBeTruthy()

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

    const refresh = await screen.findByRole('button', { name: 'Refresh workspace' })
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

    const refresh = await screen.findByRole('button', { name: 'Refresh workspace' })
    readDir.mockClear()
    repoStatus.mockClear()
    fireEvent.click(refresh)
    await waitFor(() => {
      expect(readDir).toHaveBeenCalledWith('/repo-tile')
      expect(repoStatus).toHaveBeenCalledWith('/repo-tile')
    })
  })

  it('renders active New Tab tab shape when on launchpad and morphs when an option is selected', async () => {
    act(() => setRightSidebarSection('launchpad'))

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    // Should display the active New Tab tab shape in tabstrip
    const newTabButton = screen.getByRole('button', { name: 'New Tab' })
    expect(newTabButton).toBeDefined()
    expect(screen.getByRole('button', { name: 'Close New Tab' })).toBeDefined()

    // The '+' add-tab menu is always offered, launchpad or not
    expect(screen.getByRole('button', { name: 'New tab · Open Launchpad' })).toBeDefined()

    // When an option like 'fleet' is opened, the active tab morphs to Fleet
    act(() => openWorkspaceTab('fleet'))
    expect(screen.getByRole('button', { name: 'Fleet' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'New tab · Open Launchpad' })).toBeDefined()
  })

  it('moves its tabs into the title bar only while the panel stands under it at the right edge', () => {
    const header = document.body.appendChild(document.createElement('header'))
    const slot = header.appendChild(document.createElement('div'))
    header.style.paddingRight = '144px'
    let panelWidth = 500
    let panelLeft = window.innerWidth - panelWidth

    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this === header ? new DOMRect(0, 0, window.innerWidth, 44) : new DOMRect(panelLeft, 44, panelWidth, 600)
    })

    $titlebarPanelSlot.set(slot)

    const panel = (shown: boolean) => (
      <PaneVisibleContext.Provider value={shown}>
        <RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />
      </PaneVisibleContext.Provider>
    )

    const { rerender } = render(panel(true))
    expect(slot.contains(screen.getByRole('group', { name: 'Workspace tools' }))).toBe(true)

    // Parked behind the Browser: same box, but not on screen.
    rerender(panel(false))
    expect(slot.childElementCount).toBe(0)
    rerender(panel(true))
    expect(slot.contains(screen.getByRole('group', { name: 'Workspace tools' }))).toBe(true)

    // Too narrow to fit a tab beside the window buttons.
    panelWidth = 300
    panelLeft = window.innerWidth - panelWidth
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(slot.contains(screen.getByRole('group', { name: 'Workspace tools' }))).toBe(false)

    panelWidth = 500
    panelLeft = window.innerWidth - panelWidth
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(slot.contains(screen.getByRole('group', { name: 'Workspace tools' }))).toBe(true)

    panelLeft = 0
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(slot.contains(screen.getByRole('group', { name: 'Workspace tools' }))).toBe(false)

    rect.mockRestore()
    $titlebarPanelSlot.set(null)
    header.remove()
  })

  it('renders FleetSection when section is fleet', async () => {
    act(() => setRightSidebarSection('fleet'))

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    expect(screen.getByText('No subagents in this session')).toBeDefined()
  })

  it('opens the real browser page from the + menu, not a panel section', async () => {
    act(() => openWorkspaceTab('files'))
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    fireEvent.keyDown(document.querySelector('[data-aro-add-tab]')!, { key: 'Enter' })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Browser' }))

    expect($visiblePreviewTabs.get().some(tab => tab.target.kind === 'url')).toBe(true)
    expect($rightSidebarSection.get()).toBe('files')
  })
})
