/**
 * A plugin page route registered AFTER the workspace surface mounts must
 * become navigable. Regression for late-loaded desktop plugins (disk plugins
 * load async): the route table was compiled into a memo slot keyed on
 * unrelated props, so a late `routes`-area registration never entered the
 * table — the sidebar row rendered but navigating to the path fell through
 * to the `:sessionId` chat route. Uses the REAL useContributions + registry
 * (unlike surfaces.test.tsx) because the reactive flow is the subject.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { atom } from 'nanostores'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { registry } from '@/contrib/registry'

import { ChatRoutesSurface } from './surfaces'
import type { WiringActions } from './types'

vi.mock('@/store/connections', () => ({ $activeConnectionId: atom('local') }))
// The hand-written gateway mock predates the AroSidebar import chain: pulling
// the sidebar in (module scope) reaches src/store/projects, whose module-level
// $gateway.subscribe(syncReposScanning) calls activeGateway() while the file
// evaluates. The real store exports it (src/store/gateway.ts); the mock has to
// answer it so projects.ts can finish loading, and keep it null so every
// repo-scan subscription treats "no gateway" exactly as the tests intend.
vi.mock('@/store/gateway', () => ({ $gateway: atom<unknown>(null), activeGateway: () => null }))
vi.mock('@/store/profile', async importOriginal => ({
  // Same reason as the session mock: the OLYQA model menu's controller chain
  // reads more of this store at module scope than the old mock provided.
  ...(await importOriginal()),
  $activeGatewayProfile: atom('default')
}))
vi.mock('@/store/session', async importOriginal => ({
  // The OLYQA model menu (rendered by ChatRoutesSurface) pulls the real
  // model-controller chain, whose transitive imports read more of this
  // store than the old hand-written mock provided. Spread the actual
  // module and pin only what these tests need deterministic.
  ...(await importOriginal()),
  $freshDraftReady: atom(false),
  $gatewayState: atom('open')
}))
vi.mock('../chat', () => ({ ChatView: () => <div data-testid="chat-view" /> }))
vi.mock('../chat/sidebar', () => ({ ChatSidebar: () => null }))
vi.mock('../right-sidebar/terminal/chrome', () => ({ TerminalPaneChrome: () => null }))
vi.mock('../shell/hooks/use-status-snapshot', () => ({ useStatusSnapshot: () => ({}) }))
vi.mock('../shell/hooks/use-statusbar-items', () => ({
  useStatusbarItems: () => ({ leftStatusbarItems: [], statusbarItems: [] })
}))
vi.mock('../shell/statusbar-controls', () => ({ StatusbarControls: () => null }))
vi.mock('./latest-actions', () => ({ latestChatActions: () => ({}), latestSidebarActions: () => ({}) }))
vi.mock('./panes', () => ({ setStatusbarItemGroup: vi.fn(), useStatusbarContributions: () => [] }))
vi.mock('../shell/model-menu-panel', () => ({ ModelMenuPanel: () => null }))
vi.mock('../shell/reasoning-menu-panel', () => ({ ReasoningMenuPanel: () => null }))

afterEach(() => {
  cleanup()
})

describe('ChatRoutesSurface late-registered plugin routes', () => {
  it('renders a page whose route registers after mount', () => {
    const actions = {} as unknown as WiringActions

    render(
      <MemoryRouter initialEntries={['/late-plugin']}>
        <ChatRoutesSurface actions={actions} />
      </MemoryRouter>
    )

    // Before registration the path falls through to the chat catch-all.
    expect(screen.queryByTestId('late-page')).toBeNull()
    expect(screen.getByTestId('chat-view')).toBeTruthy()

    let dispose = () => {}
    act(() => {
      dispose = registry.register({
        area: 'routes',
        id: 'late-plugin:page',
        data: { path: '/late-plugin' },
        render: () => <div data-testid="late-page" />
      })
    })

    // The late registration must reach the route table and win over the
    // `:sessionId` dynamic route.
    expect(screen.getByTestId('late-page')).toBeTruthy()
    expect(screen.queryByTestId('chat-view')).toBeNull()

    act(() => dispose())
  })
})
