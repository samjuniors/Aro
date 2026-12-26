import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $rightSidebarSection, $workspaceOpenTabs } from '@/app/right-sidebar/store'
import { $titlebarActionsSlot, $titlebarTitleSlot } from '@/app/shell/titlebar-slots'
import { PaneVisibleContext } from '@/components/pane-shell/pane-visibility'
import type * as LayoutStore from '@/store/layout'
import { $fileBrowserOpen, toggleRightSide } from '@/store/layout'
import { $sessions } from '@/store/session'

import { SessionHeader } from './session-header'

vi.mock('@/store/layout', async importOriginal => {
  const actual = await importOriginal<typeof LayoutStore>()

  return {
    ...actual,
    toggleRightSide: vi.fn(actual.toggleRightSide)
  }
})

describe('SessionHeader', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    $fileBrowserOpen.set(false)
    $workspaceOpenTabs.set([])
    $rightSidebarSection.set('files')
    $sessions.set([])
  })

  it('hides Overview button but keeps Workspace panel toggle accessible in a fresh blank session', () => {
    render(
      <MemoryRouter>
        <SessionHeader
          activeSessionId="draft_new-user"
          busy={false}
          cwd={null}
          isRoutedSessionView={false}
          messagesEmpty={true}
          onDeleteSelectedSession={vi.fn()}
          onToggleSelectedPin={vi.fn()}
          selectedSessionId="draft_new-user"
        />
      </MemoryRouter>
    )

    // In a blank session with no messages and agent not busy:
    expect(screen.queryByLabelText(/^Overview$/i)).toBeNull()
    expect(screen.getByLabelText(/Toggle side panel/i)).toBeDefined()
    // A new-user draft has no title/session bar. Its corner tab menu stays in
    // the chat pane, while session-only actions stay hidden.
    expect(document.querySelector('[data-aro-session-header-mode="corner-tabs-only"]')).not.toBeNull()
    expect(screen.getByLabelText(/New tab/i)).toBeDefined()
    expect(screen.queryByLabelText(/Session actions/i)).toBeNull()
    expect(screen.queryByText(/New session/i)).toBeNull()
  })

  it('opens the workspace new-tab surface instead of creating another chat session', () => {
    render(
      <MemoryRouter>
        <SessionHeader
          activeSessionId="draft_new-user"
          busy={false}
          cwd={null}
          isRoutedSessionView={false}
          messagesEmpty={true}
          onDeleteSelectedSession={vi.fn()}
          onToggleSelectedPin={vi.fn()}
          selectedSessionId="draft_new-user"
        />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByLabelText(/New tab/i))

    expect($rightSidebarSection.get()).toBe('terminal')
    expect(toggleRightSide).toHaveBeenCalledTimes(1)
    expect($sessions.get()).toEqual([])
  })

  it('opens and closes the side panel of a new task with the same button', () => {
    const { rerender } = render(
      <MemoryRouter>
        <SessionHeader
          activeSessionId="draft_new-user"
          busy={false}
          cwd={null}
          isRoutedSessionView={false}
          messagesEmpty={true}
          onDeleteSelectedSession={vi.fn()}
          onToggleSelectedPin={vi.fn()}
          selectedSessionId="draft_new-user"
        />
      </MemoryRouter>
    )

    const openBtn = screen.getByLabelText(/New tab/i)
    fireEvent.click(openBtn)
    expect($rightSidebarSection.get()).toBe('terminal')
    expect(toggleRightSide).toHaveBeenCalledTimes(1)

    // Simulate panel opened in store
    $fileBrowserOpen.set(true)
    rerender(
      <MemoryRouter>
        <SessionHeader
          activeSessionId="draft_new-user"
          busy={false}
          cwd={null}
          isRoutedSessionView={false}
          messagesEmpty={true}
          onDeleteSelectedSession={vi.fn()}
          onToggleSelectedPin={vi.fn()}
          selectedSessionId="draft_new-user"
        />
      </MemoryRouter>
    )

    // The same button closes it: nothing else on screen does.
    const closeBtn = screen.getByLabelText(/Toggle side panel/i)
    expect(closeBtn.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(closeBtn)
    expect(toggleRightSide).toHaveBeenCalledTimes(2)
  })

  it('opens the summary when a task starts and keeps it pinned after outside interaction', () => {
    render(
      <MemoryRouter>
        <SessionHeader
          activeSessionId="summary-start"
          busy
          cwd={null}
          isRoutedSessionView={false}
          messagesEmpty
          onDeleteSelectedSession={vi.fn()}
          onToggleSelectedPin={vi.fn()}
          selectedSessionId="summary-start"
        />
      </MemoryRouter>
    )
    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()
    fireEvent.pointerDown(document.body)
    expect(screen.getByRole('complementary', { name: 'Pinned task summary' })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Terminal' }))
    expect($rightSidebarSection.get()).toBe('terminal')
    expect(toggleRightSide).toHaveBeenCalledTimes(1)
  })

  it('respects hiding through task updates and session switches, with an explicit show action', () => {
    const header = (sessionId: string, busy: boolean) => (
      <MemoryRouter>
        <SessionHeader
          activeSessionId={sessionId}
          busy={busy}
          cwd={null}
          isRoutedSessionView
          messagesEmpty={false}
          onDeleteSelectedSession={vi.fn()}
          onToggleSelectedPin={vi.fn()}
          selectedSessionId={sessionId}
        />
      </MemoryRouter>
    )

    const { rerender } = render(header('summary-toggle', true))
    fireEvent.click(screen.getAllByRole('button', { name: 'Hide pinned summary' })[0])
    rerender(header('summary-toggle', false))
    rerender(header('summary-toggle', true))
    expect(screen.queryByRole('complementary')).toBeNull()
    rerender(header('summary-other', true))
    expect(screen.getByRole('complementary')).toBeDefined()
    rerender(header('summary-toggle', false))
    expect(screen.queryByRole('complementary')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show pinned summary' }))
    expect(screen.getByRole('complementary')).toBeDefined()
  })

  it('hands its title and buttons to the title bar and keeps the summary in the chat', () => {
    const title = document.body.appendChild(document.createElement('div'))
    const actions = document.body.appendChild(document.createElement('div'))
    $titlebarTitleSlot.set(title)
    $titlebarActionsSlot.set(actions)

    try {
      const header = (shown: boolean) => (
        <MemoryRouter>
          <PaneVisibleContext.Provider value={shown}>
            <SessionHeader
              activeSessionId="hosted"
              busy
              cwd={null}
              isRoutedSessionView
              messagesEmpty={false}
              onDeleteSelectedSession={vi.fn()}
              onToggleSelectedPin={vi.fn()}
              selectedSessionId="hosted"
            />
          </PaneVisibleContext.Provider>
        </MemoryRouter>
      )

      const { container, rerender } = render(header(true))

      expect(title.querySelector('[data-aro-chat-title]')).not.toBeNull()
      expect(actions.querySelectorAll('button').length).toBeGreaterThan(0)
      expect(container.querySelector('[data-aro-chat-title]')).toBeNull()
      expect(container.querySelector('aside.aro-pinned-summary')).not.toBeNull()

      // Behind another chat's tab it stays mounted, but its title and Delete must leave the shared bar.
      rerender(header(false))
      expect(title.childElementCount).toBe(0)
      expect(actions.childElementCount).toBe(0)
    } finally {
      $titlebarTitleSlot.set(null)
      $titlebarActionsSlot.set(null)
      title.remove()
      actions.remove()
    }
  })
})
