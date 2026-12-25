/**
 * A1 nav-stubs closure — the sidebar's Skills and Connectors
 * rows must NAVIGATE to the capabilities page on their own tab instead of
 * toggling a highlight, and the active row must be derived from the current
 * route so `aria-current="page"` is truthful. The Projects row keeps its
 * highlight toggle (its destination is the in-sidebar projects tree, not a
 * routed view), and the Settings row gains the same route-derived
 * active contract.
 *
 * The sidebar is rendered for real inside a MemoryRouter; only the IO-bearing
 * modules are mocked (same rationale as surfaces.test.tsx: the module-level
 * import chain of the sidebar reaches stores that talk to sockets at import
 * time). Stores render with their empty defaults — an empty sidebar is all
 * these assertions need.
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { atom } from 'nanostores'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $pinnedSessionIds } from '@/store/layout'
import { $desktopOnboarding } from '@/store/onboarding'
import { $freshSessionRequest } from '@/store/profile'
import { $projects } from '@/store/projects'
import { $sessions, $sessionsLoading } from '@/store/session'
import { $attentionSessionIds } from '@/store/session-states'

import { AroSidebar } from './AroSidebar'

vi.mock('./CodexProfileMenu', () => ({ CodexProfileMenu: () => null }))

vi.mock('@/contrib/react/use-contributions', () => ({ useContributions: vi.fn() }))
vi.mock('@/store/connections', () => ({ $activeConnectionId: atom('local') }))
// projects.ts runs $gateway.subscribe(syncReposScanning) at module scope,
// which calls activeGateway() — the mock must answer it (null = no gateway,
// the honest state for these tests).
vi.mock('@/store/gateway', () => ({ $gateway: atom<unknown>(null), activeGateway: () => null }))
vi.mock('@/store/profile', async importOriginal => ({
  ...(await importOriginal()),
  $activeGatewayProfile: atom('default'),
  $profiles: atom<Array<{ id: string }>>([])
}))
vi.mock('@/store/session', async importOriginal => ({
  ...(await importOriginal()),
  $freshDraftReady: atom(false),
  $gatewayState: atom('open'),
  $sessions: atom<Array<{ id: string }>>([])
}))
vi.mock('@/store/connection-registry-state', () => ({
  $connectionsRegistry: atom<Array<{ id: string; label: string }>>([])
}))
vi.mock('@/store/session-states', async importOriginal => ({
  ...(await importOriginal()),
  $attentionSessionIds: atom<string[]>([])
}))
vi.mock('@/store/cron', () => ({ $cronJobs: atom<Array<{ id: string }>>([]) }))
vi.mock('@/store/session-dot-state', () => ({
  $sessionDotStateById: atom<Record<string, unknown>>({}),
  showsRunningArc: () => false
}))
// notifications is renderer-internal toast state; the sidebar's import chain
// reaches several of its emitters (projects/session stores call notifyError
// on RPC failures). Mock every export the chain can touch so a failure in a
// store's error path can never break module evaluation.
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
// workspace-groups is pure tree logic + one store-backed selector
// (projectOwnerBySessionId re-exported into @/store/projects). The real
// module would build a map from an empty projects list anyway — the mock
// keeps the exact same shape without pulling its render-facing imports.
vi.mock('@/app/chat/sidebar/projects/workspace-groups', () => ({
  liveSessionProjectId: () => null,
  projectOwnerBySessionId: () => new Map()
}))

/** Mirrors the router location into the DOM so assertions can read it. */
function LocationProbe() {
  const location = useLocation()

  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>
}

function renderSidebarAt(initialEntry: string) {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LocationProbe />
      <AroSidebar
        currentView="chat"
        onArchiveSession={vi.fn()}
        onDeleteSession={vi.fn()}
        onNewSessionInWorkspace={vi.fn()}
      />
    </MemoryRouter>
  )
}

const rowNamed = (label: string) => screen.getByRole('button', { name: label })

afterEach(() => {
  cleanup()
})

describe('AroSidebar Autopilot tip', () => {
  it('waits for the first chat list, survives a refresh, and leaves once there are chats', () => {
    const tip = () => document.querySelector('[data-slot="feature-tip"]')
    $desktopOnboarding.set({ ...$desktopOnboarding.get(), configured: true, manual: false, freeTierReady: false })
    $sessionsLoading.set(true)
    renderSidebarAt('/')
    expect(tip()).toBeNull()

    act(() => $sessionsLoading.set(false))
    const shown = tip()
    expect(shown).not.toBeNull()

    // Reopening would put it above an open menu, where it takes that menu's Escape.
    act(() => $sessionsLoading.set(true))
    act(() => $sessionsLoading.set(false))
    expect(tip()).toBe(shown)

    act(() => $sessions.set([{ id: 's-1', title: 'Fix login bug' }] as any))
    expect(tip()).toBeNull()
    act(() => $sessions.set([]))
  })
})

describe('AroSidebar main navigation', () => {
  it('starts a controller-owned fresh draft without inserting a phantom session row', () => {
    renderSidebarAt('/settings')
    const request = $freshSessionRequest.get()
    const sessions = $sessions.get()

    fireEvent.click(screen.getByRole('button', { name: /^New session/ }))

    expect($freshSessionRequest.get()).toBe(request + 1)
    expect($sessions.get()).toBe(sessions)
    expect(screen.getByTestId('location').textContent).toBe('/')
  })

  it('routes the Skills row to the capabilities skills tab', () => {
    renderSidebarAt('/')

    fireEvent.click(rowNamed('Skills'))

    expect(screen.getByTestId('location').textContent).toBe('/capabilities?tab=skills')
  })

  it('routes the Connectors row to the capabilities connectors tab', () => {
    renderSidebarAt('/')

    fireEvent.click(rowNamed('Connectors'))

    expect(screen.getByTestId('location').textContent).toBe('/capabilities?tab=connectors')
  })

  it('derives the Skills row active state from the route (default tab is skills)', () => {
    renderSidebarAt('/capabilities')

    const skills = rowNamed('Skills')
    expect(skills.getAttribute('aria-current')).toBe('page')
    expect(skills.className).toContain('active')
    expect(rowNamed('Connectors').getAttribute('aria-current')).toBeNull()
  })

  it('derives the Connectors row active state from the route', () => {
    renderSidebarAt('/capabilities?tab=connectors')

    const connectors = rowNamed('Connectors')
    expect(connectors.getAttribute('aria-current')).toBe('page')
    expect(connectors.className).toContain('active')
    expect(rowNamed('Skills').getAttribute('aria-current')).toBeNull()
  })

  it('clears the route-derived highlights off the capabilities page', () => {
    renderSidebarAt('/capabilities?tab=toolsets')

    expect(rowNamed('Skills').getAttribute('aria-current')).toBeNull()
    expect(rowNamed('Connectors').getAttribute('aria-current')).toBeNull()
  })

  it('keeps the Projects row as a highlight toggle (not a routed view)', () => {
    renderSidebarAt('/')

    const projects = rowNamed('Projects')
    expect(projects.getAttribute('aria-current')).toBeNull()

    fireEvent.click(projects)
    expect(projects.getAttribute('aria-current')).toBe('page')
    expect(screen.getByTestId('location').textContent).toBe('/')

    fireEvent.click(projects)
    expect(projects.getAttribute('aria-current')).toBeNull()
  })

  it('derives the Settings row active state from the route', () => {
    renderSidebarAt('/settings')

    // The row's accessible name carries its ⌘, hint; match on the label part.
    const settings = screen.getByRole('button', { name: /^Settings/ })
    expect(settings.getAttribute('aria-current')).toBe('page')
    expect(settings.className).toContain('active')
  })
})

describe('AroSidebar Pinned & Projects collapsible sections', () => {
  it('pins the conversation lineage and unpins after its live id rotates', () => {
    $sessions.set([{ id: 'tip-a', title: 'Compressed chat', _lineage_root_id: 'root-a' }] as any)
    $pinnedSessionIds.set([])
    renderSidebarAt('/')
    fireEvent.click(screen.getByRole('button', { name: 'Pin chat: Compressed chat' }))
    expect($pinnedSessionIds.get()).toEqual(['root-a'])
    act(() => $sessions.set([{ id: 'tip-b', title: 'Compressed chat', _lineage_root_id: 'root-a' }] as any))
    fireEvent.click(screen.getByRole('button', { name: 'Unpin chat: Compressed chat' }))
    expect($pinnedSessionIds.get()).toEqual([])
    $sessions.set([])
  })
  it('shows the Pinned section only once something is pinned, and it folds', () => {
    $sessions.set([{ id: 's-pin', title: 'Fix login bug' }] as any)
    renderSidebarAt('/')
    expect(screen.queryByRole('button', { name: 'Collapse Pinned' })).toBeNull()
    act(() => $pinnedSessionIds.set(['s-pin']))

    // Pinned section button defaults to expanded ("Collapse Pinned")
    const pinnedHeader = screen.getByRole('button', { name: 'Collapse Pinned' })
    expect(pinnedHeader).toBeDefined()
    expect(pinnedHeader.textContent).toContain('Pinned')

    // Clicking collapses the section
    fireEvent.click(pinnedHeader)
    expect(screen.getByRole('button', { name: 'Expand Pinned' })).toBeDefined()

    // Clicking again expands it
    fireEvent.click(screen.getByRole('button', { name: 'Expand Pinned' }))
    expect(screen.getByRole('button', { name: 'Collapse Pinned' })).toBeDefined()
    $pinnedSessionIds.set([])
    $sessions.set([])
  })

  it('folds the tasks outside any project', () => {
    $sessions.set([{ id: 's-loose', title: 'Fix login bug' }] as any)
    renderSidebarAt('/')
    fireEvent.click(screen.getByRole('button', { name: 'Tasks' }))
    expect(screen.queryByRole('button', { name: 'Fix login bug' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tasks' }))
    expect(screen.getByRole('button', { name: 'Fix login bug' })).toBeDefined()
    $sessions.set([])
  })

  it('renders Projects section header with down arrow toggle and handles expand/collapse', () => {
    // The heading only shows once there is a project to group tasks under.
    $projects.set([{ id: 'p1', name: 'Demo', primary_path: '/tmp/demo' }] as any)
    renderSidebarAt('/')

    // Projects section button defaults to expanded ("Collapse Projects")
    const projectsHeader = screen.getByRole('button', { name: 'Collapse Projects' })
    expect(projectsHeader).toBeDefined()
    expect(projectsHeader.textContent).toContain('Projects')

    // Also renders the New project quick action button
    expect(screen.getByRole('button', { name: 'New project' })).toBeDefined()

    // Clicking collapses the section
    fireEvent.click(projectsHeader)
    expect(screen.getByRole('button', { name: 'Expand Projects' })).toBeDefined()

    // Clicking again expands it
    fireEvent.click(screen.getByRole('button', { name: 'Expand Projects' }))
    expect(screen.getByRole('button', { name: 'Collapse Projects' })).toBeDefined()
    $projects.set([])
  })

  it('lists sessions waiting on the user under "Needs you", only while any are waiting', () => {
    $sessions.set([
      { id: 's-wait', title: 'Fix login bug' },
      { id: 's-idle', title: 'Refactor parser' }
    ] as any)
    renderSidebarAt('/')
    expect(document.querySelector('[data-sidebar-needs-you]')).toBeNull()

    act(() => ($attentionSessionIds as any).set(['s-wait']))
    const section = document.querySelector('[data-sidebar-needs-you]')!
    expect(section.textContent).toContain('Needs you')
    expect(section.textContent).toContain('Fix login bug')
    expect(section.textContent).not.toContain('Refactor parser')

    act(() => ($attentionSessionIds as any).set([]))
    expect(document.querySelector('[data-sidebar-needs-you]')).toBeNull()
    $sessions.set([])
  })
})
