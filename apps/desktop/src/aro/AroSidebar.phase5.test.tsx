import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { atom } from 'nanostores'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $pinnedSessionIds } from '@/store/layout'
import { $selectedStoredSessionId, $sessions } from '@/store/session'
import type { SessionInfo } from '@/types/hermes'

import { AroSidebar, groupSessionsByDate } from './AroSidebar'

// Mock openSession
const mockOpenSession = vi.fn()
vi.mock('./CodexProfileMenu', () => ({ CodexProfileMenu: () => null }))

vi.mock('@/app/open-session', () => ({
  openSession: (...args: unknown[]) => mockOpenSession(...args)
}))

// Mock non-UI dependencies and IO-bearing stores
vi.mock('@/contrib/react/use-contributions', () => ({ useContributions: vi.fn() }))
vi.mock('@/store/connections', () => ({ $activeConnectionId: atom('local') }))
vi.mock('@/store/gateway', () => ({ $gateway: atom<unknown>(null), activeGateway: () => null }))
vi.mock('@/store/profile', async importOriginal => ({
  ...(await importOriginal()),
  $activeGatewayProfile: atom('default'),
  $profiles: atom<Array<{ id: string }>>([])
}))
vi.mock('@/store/connection-registry-state', () => ({
  $connectionsRegistry: atom<Array<{ id: string; label: string }>>([])
}))
vi.mock('@/store/cron', () => ({ $cronJobs: atom<Array<{ id: string }>>([]) }))
vi.mock('@/store/session-dot-state', () => ({
  $sessionDotStateById: atom<Record<string, unknown>>({}),
  showsRunningArc: () => false
}))
vi.mock('@/store/notifications', async importOriginal => ({
  ...(await importOriginal()),
  notify: vi.fn(),
  notifyError: vi.fn(),
  dismissNotification: vi.fn(),
  clearNotifications: vi.fn()
}))
vi.mock('@/api/sessions', () => ({ deleteSession: vi.fn(), renameSession: vi.fn() }))
vi.mock('./AroProjectDialog', () => ({ AroProjectDialog: () => null }))
vi.mock('@/app/chat/sidebar/projects/worktree-dialog', () => ({ WorktreeDialog: () => null }))
vi.mock('@/app/chat/sidebar/projects/workspace-groups', () => ({
  liveSessionProjectId: () => null,
  projectOwnerBySessionId: () => new Map()
}))

// Mock icons
vi.mock('./Icons', () => ({
  IconArchive: () => <span data-testid="icon-archive" />,
  IconCheck: () => <span data-testid="icon-check" />,
  IconChevronDown: () => <span data-testid="icon-chevron" />,
  IconCopy: () => <span data-testid="icon-copy" />,
  IconFolder: () => <span data-testid="icon-folder" />,
  IconMoon: () => <span data-testid="icon-moon" />,
  IconMore: () => <span data-testid="icon-more" />,
  IconPanelLeft: () => <span data-testid="icon-panel" />,
  IconPencil: () => <span data-testid="icon-pencil" />,
  IconPin: () => <span data-testid="icon-pin" />,
  IconPlug: () => <span data-testid="icon-plug" />,
  IconPlus: () => <span data-testid="icon-plus" />,
  IconSearch: () => <span data-testid="icon-search" />,
  IconSettings: () => <span data-testid="icon-settings" />,
  IconSliders: () => <span data-testid="icon-sliders" />,
  IconSpark: () => <span data-testid="icon-spark" />,
  IconSun: () => <span data-testid="icon-sun" />,
  IconTrash: () => <span data-testid="icon-trash" />,
  IconUnpin: () => <span data-testid="icon-unpin" />,
  IconX: () => <span data-testid="icon-x" />
}))

// Mock Codicon
vi.mock('@/components/codicon', () => ({
  Codicon: () => <span data-testid="codicon" />
}))

function makeSession(overrides: Partial<SessionInfo> & { id: string }): SessionInfo {
  const ts = overrides.last_active ?? overrides.started_at ?? Date.now()

  return {
    ended_at: null,
    input_tokens: 0,
    output_tokens: 0,
    is_active: false,
    last_active: ts,
    message_count: 1,
    model: null,
    preview: null,
    source: null,
    started_at: ts,
    title: 'Test Session',
    tool_call_count: 0,
    ...overrides
  }
}

beforeEach(() => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
    cb(0)

    return 0
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  $sessions.set([])
  $pinnedSessionIds.set([])
  $selectedStoredSessionId.set(null)
})

describe('Phase 5: Session Sidebar Chronological Grouping', () => {
  it('groups sessions into Today, Yesterday, Previous 7 Days, and Older', () => {
    const now = Date.now()
    const oneDay = 86_400_000

    const mockSessions: SessionInfo[] = [
      makeSession({ id: 's1', title: 'Session Today', last_active: now, started_at: now }),
      makeSession({ id: 's2', title: 'Session Yesterday', last_active: now - oneDay, started_at: now - oneDay }),
      makeSession({ id: 's3', title: 'Session 3 Days Ago', last_active: now - 3 * oneDay, started_at: now - 3 * oneDay }),
      makeSession({ id: 's4', title: 'Session 20 Days Ago', last_active: now - 20 * oneDay, started_at: now - 20 * oneDay })
    ]

    const groups = groupSessionsByDate(mockSessions)
    expect(groups.map(g => g.label)).toEqual(['Today', 'Yesterday', 'Previous 7 Days', 'Older'])
    expect(groups[0].sessions[0].title).toBe('Session Today')
    expect(groups[1].sessions[0].title).toBe('Session Yesterday')
    expect(groups[2].sessions[0].title).toBe('Session 3 Days Ago')
    expect(groups[3].sessions[0].title).toBe('Session 20 Days Ago')
  })

  it('suppresses redundant date headers when all sessions fall into one bucket or count is small', () => {
    const now = Date.now()

    const mockSessions: SessionInfo[] = [
      makeSession({ id: 's1', title: 'Only Today A', last_active: now }),
      makeSession({ id: 's2', title: 'Only Today B', last_active: now })
    ]

    const groups = groupSessionsByDate(mockSessions)
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBe('')
  })
})

describe('Phase 5: Search Input Polish & Clear Button', () => {
  it('shows clear button when query is present and clears search on click', () => {
    render(
      <MemoryRouter>
        <AroSidebar />
      </MemoryRouter>
    )

    const searchInput = screen.getByPlaceholderText('Search sessions')
    expect(screen.queryByLabelText('Clear search')).toBeNull()

    fireEvent.change(searchInput, { target: { value: 'test query' } })
    const clearBtn = screen.getByLabelText('Clear search')
    expect(clearBtn).toBeDefined()

    fireEvent.click(clearBtn)
    expect((searchInput as HTMLInputElement).value).toBe('')
    expect(screen.queryByLabelText('Clear search')).toBeNull()
  })
})

describe('Phase 5: Keyboard Navigation & Selection', () => {
  it('supports ArrowDown, ArrowUp, and Enter to navigate session rows', () => {
    const mockSessions: SessionInfo[] = [
      makeSession({ id: 'sess-1', title: 'First Session' }),
      makeSession({ id: 'sess-2', title: 'Second Session' }),
      makeSession({ id: 'sess-3', title: 'Third Session' }),
      makeSession({ id: 'sess-4', title: 'Fourth Session' })
    ]

    $sessions.set(mockSessions)

    render(
      <MemoryRouter>
        <AroSidebar />
      </MemoryRouter>
    )

    // Press ArrowDown to select first row
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    const row1 = document.querySelector('[data-session="sess-1"]')
    expect(row1?.classList.contains('keyboard-selected')).toBe(true)

    // Press ArrowDown again to move to second row
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    const row2 = document.querySelector('[data-session="sess-2"]')
    expect(row1?.classList.contains('keyboard-selected')).toBe(false)
    expect(row2?.classList.contains('keyboard-selected')).toBe(true)

    // Press ArrowUp to move back to first row
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(row1?.classList.contains('keyboard-selected')).toBe(true)
    expect(row2?.classList.contains('keyboard-selected')).toBe(false)

    // Press Enter to activate
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(mockOpenSession).toHaveBeenCalledWith('sess-1', expect.any(Function))
  })

  it('supports Cmd/Ctrl+F to focus search input and Escape to clear/close', () => {
    render(
      <MemoryRouter>
        <AroSidebar />
      </MemoryRouter>
    )

    const searchInput = screen.getByPlaceholderText('Search sessions')
    act(() => {
      fireEvent.keyDown(window, { key: 'f', ctrlKey: true })
    })
    expect(document.activeElement).toBe(searchInput)

    act(() => {
      fireEvent.change(searchInput, { target: { value: 'some query' } })
    })
    expect((searchInput as HTMLInputElement).value).toBe('some query')

    act(() => {
      fireEvent.keyDown(searchInput, { key: 'Escape' })
    })
    expect((searchInput as HTMLInputElement).value).toBe('')
  })
})

describe('Phase 5: Context Menu Actions & Right Click', () => {
  it('supports right-click on session row to reveal context menu actions including Copy title', async () => {
    const mockSessions: SessionInfo[] = [
      makeSession({ id: 'row-1', title: 'Alpha Chat' })
    ]

    $sessions.set(mockSessions)

    render(
      <MemoryRouter>
        <AroSidebar />
      </MemoryRouter>
    )

    const row = document.querySelector('[data-session="row-1"]')
    expect(row).toBeDefined()

    // Trigger right click context menu
    fireEvent.contextMenu(row!)

    // Context menu items should be available
    expect(screen.getByText('Copy title')).toBeDefined()
    expect(screen.getByText('Rename')).toBeDefined()
    expect(screen.getByText('Pin')).toBeDefined()
  })
})
