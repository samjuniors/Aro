import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { $rightSidebarSection } from '@/app/right-sidebar/store'
import { $backgroundStatusBySession } from '@/store/composer-status'
import { $fileBrowserOpen } from '@/store/layout'
import { $messages, $selectedStoredSessionId } from '@/store/session'
import { $todosBySession } from '@/store/todos'

import {
  isOverviewPanelVisible,
  PinnedSummary,
  resetPinnedSummaryState,
  setWorkspacePanelPercentage
} from './pinned-summary'
import { PINNED_SUMMARY_PREFS_KEY, readSummaryPrefs } from './pinned-summary-prefs'

describe('PinnedSummary Dynamic Overview Panel Visibility', () => {
  const sessionKey = 'test-session-1'

  beforeEach(() => {
    resetPinnedSummaryState()
    $fileBrowserOpen.set(false)
    $backgroundStatusBySession.set({})
    $todosBySession.set({})
    $selectedStoredSessionId.set(null)
    $messages.set([])
  })

  afterEach(() => {
    cleanup()
    resetPinnedSummaryState()
    $fileBrowserOpen.set(false)
    $selectedStoredSessionId.set(null)
    $messages.set([])
  })

  it('invents no sources, pull requests or filler for an idle session', () => {
    render(<PinnedSummary added={0} completed={0} removed={0} running={0} sessionKey={sessionKey} title="OLYQA" />)

    expect(screen.queryByText('Sources')).toBeNull()
    expect(screen.queryByText(/#\d+/)).toBeNull()
    expect(screen.queryByText(/Sources · \d/)).toBeNull()
  })

  it('keeps the card shut while the session is idle until the user opens it', () => {
    render(<PinnedSummary added={0} completed={0} removed={0} running={0} sessionKey={sessionKey} title="OLYQA" />)

    expect(screen.queryByRole('complementary')).toBeNull()
    // The header has the panel toggle only; Terminal lives in the side panel. Changes waits until the task has changes.
    expect(screen.getByRole('button', { name: 'Toggle side panel' })).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Open terminal' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open changes' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show pinned summary' }))
    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()
  })

  it('shows change counts on the changes segment, and it opens the changes section', () => {
    render(<PinnedSummary added={5} completed={0} removed={2} running={0} sessionKey={sessionKey} title="OLYQA" />)

    const chip = screen.getByRole('button', { name: 'Open changes' })
    expect(chip.textContent).toContain('+5')
    expect(chip.textContent).toContain('−2')
    fireEvent.click(chip)
    expect($rightSidebarSection.get()).toBe('changes')
  })

  it('pure helper isOverviewPanelVisible respects all dynamic size and toggle rules', () => {
    // 1. Workspace closed (0%): visible by default
    expect(isOverviewPanelVisible(sessionKey, false, 0, false, false, false)).toBe(true)

    // 2. Workspace closed, but user manually closed it: hidden
    expect(isOverviewPanelVisible(sessionKey, false, 0, false, false, true)).toBe(false)

    // 3. Workspace open and < 25%: both visible
    expect(isOverviewPanelVisible(sessionKey, true, 20, false, false, false)).toBe(true)

    // 4. Workspace open and >= 25%: disappears
    expect(isOverviewPanelVisible(sessionKey, true, 25, false, false, false)).toBe(false)
    expect(isOverviewPanelVisible(sessionKey, true, 30, false, false, false)).toBe(false)

    // 5. Workspace open, >= 25%, but user explicitly forced it open: visible
    expect(isOverviewPanelVisible(sessionKey, true, 30, false, true, false)).toBe(true)

    // 6. Workspace open, < 25%, but user hid by toggle: stays hidden (no change)
    expect(isOverviewPanelVisible(sessionKey, true, 18, true, false, false)).toBe(false)
    expect(isOverviewPanelVisible(sessionKey, true, 22, true, false, false)).toBe(false)
  })

  it('shows only real user sources, deduplicates them, and collapses their controls', () => {
    $selectedStoredSessionId.set(sessionKey)
    $messages.set([
      { id: 'user-source', role: 'user', attachmentRefs: ['@file:src/main.ts'], parts: [{ type: 'text', text: 'Review @file:src/main.ts and @file:README.md' }] },
      { id: 'assistant-source', role: 'assistant', parts: [{ type: 'text', text: 'Mention @file:invented.txt' }] }
    ])
    render(<PinnedSummary added={0} completed={0} removed={0} running={0} sessionKey={sessionKey} title="A" />)
    expect(screen.getAllByText('main.ts')).toHaveLength(1)
    expect(screen.getByText('README.md')).toBeDefined()
    expect(screen.queryByText('invented.txt')).toBeNull()
    const sources = screen.getByRole('button', { name: 'Sources' })
    fireEvent.click(sources)
    expect(sources.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('README.md').closest('.aro-summary-disclosure')?.hasAttribute('inert')).toBe(true)
  })

  it('renders overview panel when workspace panel is opened and size is less than 25% (both visible)', () => {
    act(() => {
      $fileBrowserOpen.set(true)
      setWorkspacePanelPercentage(20)
    })

    render(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    // Both should be visible
    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()
    expect(screen.getAllByRole('button', { name: 'Hide pinned summary' })[0]).toBeDefined()
  })

  it('disappears when workspace panel size increases to 25% or greater of screen', () => {
    act(() => {
      $fileBrowserOpen.set(true)
      setWorkspacePanelPercentage(20)
    })

    const { rerender } = render(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()

    // Workspace size increases to 25% of screen
    act(() => {
      setWorkspacePanelPercentage(25)
    })
    rerender(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    // Overview panel disappears
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.getByRole('button', { name: 'Show pinned summary' })).toBeDefined()

    // Increases further to 35%
    act(() => {
      setWorkspacePanelPercentage(35)
    })
    rerender(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('reappears when workspace panel size decreases to less than 25%', () => {
    act(() => {
      $fileBrowserOpen.set(true)
      setWorkspacePanelPercentage(30)
    })

    const { rerender } = render(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    // Disappeared at 30%
    expect(screen.queryByRole('complementary')).toBeNull()

    // Decreases to 18% (< 25%)
    act(() => {
      setWorkspacePanelPercentage(18)
    })
    rerender(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    // Reappears!
    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()
  })

  it('keeps overview panel hidden when user toggles it off while workspace panel is open ("no change")', () => {
    act(() => {
      $fileBrowserOpen.set(true)
      setWorkspacePanelPercentage(20)
    })

    const { rerender } = render(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()

    // User hides overview panel via toggle button while workspace panel is open
    act(() => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Hide pinned summary' })[0])
    })
    expect(screen.queryByRole('complementary')).toBeNull()

    // Workspace panel resizes under 25% (15%, 22%) -> stays hidden ("no change")
    act(() => {
      setWorkspacePanelPercentage(15)
    })
    rerender(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )
    expect(screen.queryByRole('complementary')).toBeNull()

    act(() => {
      setWorkspacePanelPercentage(22)
    })
    rerender(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('reappears when workspace panel is hidden and 0 percentage', () => {
    act(() => {
      $fileBrowserOpen.set(true)
      setWorkspacePanelPercentage(20)
    })

    const { rerender } = render(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    // User hides overview panel while workspace panel is open
    act(() => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Hide pinned summary' })[0])
    })
    expect(screen.queryByRole('complementary')).toBeNull()

    // Workspace panel is now closed (hidden and 0 percentage)
    act(() => {
      $fileBrowserOpen.set(false)
      setWorkspacePanelPercentage(0)
    })
    rerender(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    // Overview panel reappears!
    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()
  })

  it('allows user to force open overview panel even if workspace panel is >= 25%', () => {
    $fileBrowserOpen.set(true)
    setWorkspacePanelPercentage(30)

    const { rerender } = render(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    expect(screen.queryByRole('complementary')).toBeNull()

    // User explicitly clicks toggle to show overview panel
    fireEvent.click(screen.getByRole('button', { name: 'Show pinned summary' }))
    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()

    // User clicks again to hide it
    fireEvent.click(screen.getAllByRole('button', { name: 'Hide pinned summary' })[0])
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('closes through its header toggle without a duplicate close control inside the card', () => {
    $fileBrowserOpen.set(true)
    setWorkspacePanelPercentage(20)

    render(
      <PinnedSummary
        added={5}
        completed={2}
        removed={1}
        running={1}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    const closeButtons = screen.getAllByRole('button', { name: 'Hide pinned summary' })
    expect(closeButtons).toHaveLength(1)
    expect(screen.getByRole('complementary').contains(closeButtons[0])).toBe(false)
    fireEvent.click(closeButtons[0])

    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('collapses and expands via the collapsible chevron arrow button in the header', () => {
    $fileBrowserOpen.set(false)

    render(
      <PinnedSummary
        added={3}
        completed={1}
        removed={0}
        running={2}
        sessionKey={sessionKey}
        title="Test Project"
      />
    )

    // Initially expanded
    expect(screen.getByRole('button', { name: 'Collapse summary' })).toBeDefined()
    expect(within(screen.getByRole('complementary', { name: 'Pinned task summary' })).getByText('Changes')).toBeDefined()
    expect(screen.getByText('Agents')).toBeDefined()

    // Click collapse arrow button
    fireEvent.click(screen.getByRole('button', { name: 'Collapse summary' }))

    // Now collapsed: body hidden, button says Expand summary, and compact badges visible in header
    expect(screen.getByRole('button', { name: 'Expand summary' })).toBeDefined()
    expect(within(screen.getByRole('complementary', { name: 'Pinned task summary' })).getByText('Changes').closest('.aro-summary-disclosure')?.hasAttribute('inert')).toBe(true)

    // Click expand arrow button
    fireEvent.click(screen.getByRole('button', { name: 'Expand summary' }))
    expect(screen.getByRole('button', { name: 'Collapse summary' })).toBeDefined()
    expect(within(screen.getByRole('complementary', { name: 'Pinned task summary' })).getByText('Changes').closest('.aro-summary-disclosure')?.hasAttribute('inert')).toBe(false)
  })

  it('dynamically hides Changes and Subagents rows when their counts are 0', () => {
    $fileBrowserOpen.set(false)

    render(
      <PinnedSummary
        added={0}
        completed={0}
        removed={0}
        running={0}
        sessionKey={sessionKey}
        title="Empty Project"
      />
    )

    // Changes row should not be displayed
    expect(screen.queryAllByText('Changes').filter(el => !el.closest('.aro-work-segments'))).toHaveLength(0)
    // Subagents section should not be displayed
    expect(screen.queryByText('Fleet & Subagents')).toBeNull()
    // The side panel's own tabs are not repeated here
    fireEvent.click(screen.getByRole('button', { name: 'Show pinned summary' }))
    expect(screen.getByText('This task has no activity yet')).toBeDefined()
    expect(screen.queryByRole('button', { name: /^(Review|Files|Terminal|Browser|Plugins)$/ })).toBeNull()
  })

  it('wires Subagents click to openSection("fleet")', () => {
    $fileBrowserOpen.set(false)
    $rightSidebarSection.set('overview')

    render(
      <PinnedSummary
        added={0}
        completed={1}
        removed={0}
        running={1}
        sessionKey={sessionKey}
        title="Delegated Project"
      />
    )

    const fleetButton = screen.getByText('Fleet').closest('button')!
    expect(fleetButton).toBeDefined()

    fireEvent.click(fleetButton)

    // Should open the fleet section in right sidebar
    expect($rightSidebarSection.get()).toBe('fleet')
  })

  it('shows only the owning session processes and plan across A → B → A', () => {
    $fileBrowserOpen.set(false)

    act(() => {
      $backgroundStatusBySession.set({
        [sessionKey]: [{ id: 'process-a', title: 'npm run dev', type: 'background', state: 'running' }],
        'session-b': [{ id: 'process-b', title: 'python worker.py', type: 'background', state: 'running' }]
      })
      // Set active running tool
      $messages.set([
        {
          id: 'm1',
          role: 'assistant',
          parts: [
            {
              type: 'tool-call',
              toolName: 'read_file',
              args: { path: 'src/main.ts' }
            }
          ]
        } as any
      ])

      // Set active plan task
      $todosBySession.set({
        [sessionKey]: [
          { id: '1', content: 'Configure backend adapter', status: 'completed' },
          { id: '2', content: 'Implement fleet monitoring UI', status: 'in_progress' }
        ] as any
      })
    })

    const { rerender } = render(
      <PinnedSummary
        added={4}
        completed={0}
        removed={2}
        running={0}
        sessionKey={sessionKey}
        title="Active Project"
      />
    )

    expect(screen.getByText('npm run dev')).toBeDefined()
    expect(screen.queryByText('src/main.ts')).toBeNull()
    expect(screen.queryByText('python worker.py')).toBeNull()

    // Current task
    expect(screen.getByText('Implement fleet monitoring UI')).toBeDefined()
    rerender(<PinnedSummary added={0} completed={0} removed={0} running={0} sessionKey="session-b" title="B" />)
    expect(screen.getByText('python worker.py')).toBeDefined()
    expect(screen.queryByText('npm run dev')).toBeNull()
    expect(screen.queryByText('Implement fleet monitoring UI')).toBeNull()
    rerender(<PinnedSummary added={0} completed={0} removed={0} running={0} sessionKey={sessionKey} title="A" />)
    expect(screen.getByText('npm run dev')).toBeDefined()
    expect(screen.getByText('Implement fleet monitoring UI')).toBeDefined()
  })

  it('keeps new sections visible for someone who saved their choices before those existed', () => {
    localStorage.setItem(PINNED_SUMMARY_PREFS_KEY, JSON.stringify({ sources: false }))

    expect(readSummaryPrefs()).toMatchObject({ artifacts: true, sources: false })
    localStorage.removeItem(PINNED_SUMMARY_PREFS_KEY)
  })

  it('shows three rows of a longer section, its full count, and the rest on request', () => {
    $selectedStoredSessionId.set(sessionKey)
    $messages.set([
      {
        id: 'links',
        parts: [{ text: [1, 2, 3, 4, 5].map(n => `https://example.com/${n}`).join(' '), type: 'text' }],
        role: 'assistant'
      }
    ])
    render(<PinnedSummary added={0} completed={0} removed={0} running={0} sessionKey={sessionKey} title="A" />)

    const section = screen.getByRole('button', { name: 'Links' }).closest<HTMLElement>('.aro-summary-section')!
    expect(within(section).getByText('5')).toBeDefined()
    expect(within(section).getAllByText(/example\.com/)).toHaveLength(3)
    fireEvent.click(within(section).getByRole('button', { name: /2/, expanded: false }))
    expect(within(section).getAllByText(/example\.com/)).toHaveLength(5)
  })
})
