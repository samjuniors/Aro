import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { atom } from 'nanostores'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PRIMARY_SESSION_VIEW, type SessionView, SessionViewProvider } from '@/app/chat/session-view'
import { $rightSidebarSection } from '@/app/right-sidebar/store'
import { $currentUsage, $gatewayState } from '@/store/session'

import { WorkStrip } from './work-strip'

vi.mock('@/store/layout', async importOriginal => ({ ...(await importOriginal<object>()), toggleRightSide: vi.fn() }))

const view = (over: Partial<SessionView> = {}): SessionView => ({
  ...PRIMARY_SESSION_VIEW,
  $busy: atom(false),
  $messagesEmpty: atom(false),
  $storedId: atom<null | string>('s1'),
  $turnStartedAt: atom<null | number>(null),
  ...over
})

const mount = (value: SessionView) =>
  render(
    <SessionViewProvider value={value}>
      <WorkStrip />
    </SessionViewProvider>
  )

const usage = $currentUsage.get()

describe('WorkStrip', () => {
  beforeEach(() => {
    $gatewayState.set('open')
    $currentUsage.set({ ...usage, cost_usd: undefined })
  })

  afterEach(() => {
    cleanup()
    $gatewayState.set('idle')
    $currentUsage.set(usage)
  })

  it('shows cost and elapsed only when the session reports them', () => {
    mount(view())
    expect(screen.getByRole('status').textContent).toBe('Ready')
    expect(screen.queryByText(/\$/)).toBeNull()
    cleanup()

    $currentUsage.set({ ...usage, cost_usd: 1.234 })
    mount(view({ $busy: atom(true), $turnStartedAt: atom<null | number>(Date.now() - 5000) }))
    expect(screen.getByRole('status').textContent).toBe('Working')
    expect(screen.getByText('$1.23')).toBeDefined()
    expect(document.querySelector('[data-aro-work-strip]')?.textContent).toMatch(/0:0\d/)
  })

  it('opens the real panes, and stays out of an empty draft and of tiles', () => {
    mount(view())
    fireEvent.click(screen.getByRole('button', { name: 'Review' }))
    expect($rightSidebarSection.get()).toBe('changes')
    cleanup()

    mount(view({ $messagesEmpty: atom(true) }))
    expect(screen.queryByRole('status')).toBeNull()
    cleanup()

    mount(view({ kind: 'tile' }))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
