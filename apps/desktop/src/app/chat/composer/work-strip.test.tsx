import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { atom } from 'nanostores'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PRIMARY_SESSION_VIEW, type SessionView, SessionViewProvider } from '@/app/chat/session-view'
import { $rightSidebarSection } from '@/app/right-sidebar/store'
import type { ChatMessage } from '@/lib/chat-messages'
import { $backgroundStatusBySession } from '@/store/composer-status'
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

  it('says what the turn is doing, and falls back to thinking between steps', () => {
    const call = (toolName: string, result?: unknown) => ({
      args: {},
      argsText: '{}',
      result,
      toolCallId: toolName,
      toolName,
      type: 'tool-call' as const
    })

    const $messages = atom<ChatMessage[]>([])
    const mood = () => window.document.querySelector('.aro-work-mood')
    const show = (parts: unknown[]) => act(() => $messages.set([{ id: 'a1', parts, role: 'assistant' } as ChatMessage]))

    mount(view({ $busy: atom(true), $messages }))
    expect(mood()?.textContent).toBe('Thinking…')
    show([call('web_search')])
    expect(mood()?.textContent).toBe('Browsing the web…')
    show([call('web_search', 'ok'), call('terminal')])
    expect(mood()?.textContent).toBe('Running a command…')
    show([call('terminal', 'ok')])
    expect(mood()?.textContent).toBe('Thinking…')
    show([call('terminal', 'ok'), { text: 'Done', type: 'text' }])
    expect(mood()?.textContent).toBe('Writing…')
  })

  it('counts running tasks and opens the pane that shows them', () => {
    const task = { id: 'p1', state: 'running' as const, title: 'npm run dev', type: 'background' as const }
    $backgroundStatusBySession.set({ r1: [task, { ...task, id: 'p2', state: 'done' }] })
    mount(view({ $busy: atom(true), $runtimeId: atom<null | string>('r1') }))

    fireEvent.click(screen.getByRole('button', { name: '1 running task' }))
    expect($rightSidebarSection.get()).toBe('terminal')
    $backgroundStatusBySession.set({})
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
