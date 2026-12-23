import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { atom } from 'nanostores'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adapters } from '@/adapters'
import { PRIMARY_SESSION_VIEW, SessionViewProvider } from '@/app/chat/session-view'
import type { ChatMessage } from '@/lib/chat-messages'
import {
  $activeSessionId,
  $selectedStoredSessionId,
  $workspaceCwdOwner,
  setCurrentCwd
} from '@/store/session'
import { $todosBySession } from '@/store/todos'

import { $rightSidebarSection, $workspaceOpenTabs, CHAT_TABS_STORAGE_KEY, setRightSidebarSection } from './store'

import { RightSidebarPane } from './index'

function getWorkspaceTab(section: string) {
  const tab = screen.getByRole('group', { name: 'Workspace tools' }).querySelector<HTMLButtonElement>(
    `[data-workspace-tab="${section}"]`
  )

  if (!tab) {
    throw new Error(`Workspace tab "${section}" was not rendered`)
  }

  return tab
}

describe('Right Context Rail', () => {
  beforeEach(() => {
    $todosBySession.set({})
    $activeSessionId.set('test-session')
    $selectedStoredSessionId.set('test-session')
    $workspaceCwdOwner.set('test-session')
    setCurrentCwd('')
    // Tabs belong to the chat, so select it first.
    $workspaceOpenTabs.set(['files', 'changes', 'terminal', 'search', 'browser', 'plan', 'context', 'git'])
    setRightSidebarSection('files')
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    $workspaceOpenTabs.set(['files', 'changes', 'terminal', 'search', 'browser', 'plan', 'context', 'git'])
    setRightSidebarSection('files')
    $todosBySession.set({})
    $activeSessionId.set(null)
    $selectedStoredSessionId.set(null)
    $workspaceCwdOwner.set(null)
    setCurrentCwd('')
  })

  it('switches to Plan section and shows empty state when no todos', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const planBtn = getWorkspaceTab('plan')
    fireEvent.click(planBtn)

    expect(screen.getByText('No active plan')).toBeDefined()
    expect(
      screen.getByText('The agent will create and maintain steps as tasks are planned and executed.')
    ).toBeDefined()
  })

  it('keeps the active tab focusable and labels its workspace region', () => {
    $workspaceOpenTabs.set(['files', 'terminal'])

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const filesTab = getWorkspaceTab('files')
    const terminalTab = getWorkspaceTab('terminal')
    const workspace = screen.getByRole('region')

    expect(filesTab.tabIndex).toBe(0)
    expect(workspace.getAttribute('aria-labelledby')).toBe(filesTab.id)

    filesTab.focus()
    fireEvent.keyDown(filesTab, { key: 'ArrowRight' })

    expect(globalThis.document.activeElement).toBe(terminalTab)
    expect(terminalTab.getAttribute('aria-pressed')).toBe('true')
  })

  it('renders live todos in Plan section when present', () => {
    $todosBySession.set({
      'test-session': [
        { id: '1', content: 'Configure OLYQA UI layer', status: 'completed' },
        { id: '2', content: 'Run verification tests', status: 'in_progress' },
        { id: '3', content: 'Final code audit', status: 'pending' },
      ],
    })

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const planBtn = getWorkspaceTab('plan')
    fireEvent.click(planBtn)

    expect(screen.getByText('Implementation plan')).toBeDefined()
    expect(screen.getByText('1/3 tasks')).toBeDefined()
    expect(screen.getByText('Configure OLYQA UI layer')).toBeDefined()
    expect(screen.getByText('Run verification tests')).toBeDefined()
    expect(screen.getByText('Final code audit')).toBeDefined()
  })

  it('switches to Git section and renders empty state without workspace git', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const gitBtn = getWorkspaceTab('git')
    fireEvent.click(gitBtn)

    expect(screen.getByText('No Git Repository')).toBeDefined()
  })

  it('switches to Terminal section and mounts terminal slot', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const terminalBtn = getWorkspaceTab('terminal')
    fireEvent.click(terminalBtn)

    expect(screen.getByRole('button', { name: 'Clear terminal' })).toBeDefined()
    expect(globalThis.document.querySelector('[data-terminal-slot]')).not.toBeNull()
  })

  it('switches to Context section and shows context window info', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const contextBtn = getWorkspaceTab('context')
    fireEvent.click(contextBtn)

    expect(screen.getByText('Context window')).toBeDefined()
    expect(screen.getByText('MCP Connectors')).toBeDefined()
  })

  it('switches to Search section and renders empty state without workspace', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const searchBtn = getWorkspaceTab('search')
    fireEvent.click(searchBtn)

    expect(screen.getByText('No workspace open')).toBeDefined()
    expect(
      screen.getByText('Open a project or folder to search text and code across workspace files.')
    ).toBeDefined()
  })

  it('switches to Search section with workspace and allows searching', async () => {
    const search = vi.spyOn(adapters.codeSearch, 'search').mockResolvedValue({ hits: [], scannedFiles: 1, truncated: false })
    setCurrentCwd('/repo')

    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const searchBtn = getWorkspaceTab('search')
    fireEvent.click(searchBtn)

    const input = screen.getByPlaceholderText('Search project files…')
    expect(input).toBeDefined()

    fireEvent.change(input, { target: { value: 'test-needle' } })

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 150))
    })

    await waitFor(() => {
      expect(search).toHaveBeenCalledWith({ query: 'test-needle', root: '/repo' })
      expect(screen.getByText('no matches for “test-needle”')).toBeDefined()
    })
  })

  it('switches to Browser section and renders empty state and controls', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const browserBtn = getWorkspaceTab('browser')
    fireEvent.click(browserBtn)

    expect(screen.getByText('No page open')).toBeDefined()
    expect(screen.getByRole('textbox', { name: 'Preview URL' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Desktop viewport' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Tablet (768px) viewport' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Mobile (390px) viewport' })).toBeDefined()
  })

  it('shows sources from the current chat in the Sources tab', () => {
    const message: ChatMessage = {
      id: 'source-message',
      role: 'user',
      parts: [{ type: 'text', text: 'Review this file.' }],
      attachmentRefs: ['@file:/repo/notes.md']
    }

    $workspaceOpenTabs.set(['sources'])
    setRightSidebarSection('sources')
    render(
      <SessionViewProvider value={{ ...PRIMARY_SESSION_VIEW, $messages: atom([message]) }}>
        <RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />
      </SessionViewProvider>
    )

    expect(screen.getByRole('button', { name: 'notes.md' })).toBeDefined()
  })

  it('allows navigating to a preview URL in Browser section', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const browserBtn = getWorkspaceTab('browser')
    fireEvent.click(browserBtn)

    const urlInput = screen.getByRole('textbox', { name: 'Preview URL' })
    fireEvent.change(urlInput, { target: { value: 'https://example.org/test' } })

    const openBtn = screen.getByRole('button', { name: 'Open' })
    fireEvent.click(openBtn)

    const iframe = globalThis.document.querySelector('iframe')
    expect(iframe).not.toBeNull()
    expect(iframe?.getAttribute('src')).toBe('https://example.org/test')
  })

  it('persists right sidebar active section to storage', () => {
    render(<RightSidebarPane onActivateFile={vi.fn()} onActivateFolder={vi.fn()} />)

    const searchBtn = getWorkspaceTab('search')
    fireEvent.click(searchBtn)

    expect($rightSidebarSection.get()).toBe('search')
    const saved = JSON.parse(window.localStorage.getItem(CHAT_TABS_STORAGE_KEY) ?? '{}')
    expect(saved['test-session'].section).toBe('search')
  })
})
