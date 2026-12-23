import { beforeEach, describe, expect, it, vi } from 'vitest'

const load = async () => ({
  created: await import('@/app/session/hooks/use-session-actions/created-this-run'),
  session: await import('@/store/session'),
  tabs: await import('./store')
})

describe('side panel tabs per chat', () => {
  beforeEach(() => {
    vi.resetModules()
    window.localStorage.clear()
  })

  it('starts a fresh chat on the launch list and gives each chat its own tabs back, across a restart', async () => {
    const { session, tabs } = await load()

    expect(tabs.$workspaceOpenTabs.get()).toEqual([])
    expect(tabs.$rightSidebarSection.get()).toBe('launchpad')

    session.$selectedStoredSessionId.set('a')
    tabs.openWorkspaceTab('files')
    session.$selectedStoredSessionId.set('b')
    expect(tabs.$workspaceOpenTabs.get()).toEqual([])

    vi.resetModules()
    const next = await load()
    next.session.$selectedStoredSessionId.set('a')
    expect(next.tabs.$workspaceOpenTabs.get()).toEqual(['files'])
    expect(next.tabs.$rightSidebarSection.get()).toBe('files')
  })

  it('keeps the tabs opened on the new-task screen when its chat is created, and starts the next one clean', async () => {
    const { created, session, tabs } = await load()
    session.$selectedStoredSessionId.set(null)
    tabs.openWorkspaceTab('terminal')

    created.markSessionCreatedThisRun('new')
    session.$selectedStoredSessionId.set('new')
    expect(tabs.$workspaceOpenTabs.get()).toEqual(['terminal'])

    session.$selectedStoredSessionId.set(null)
    expect(tabs.$workspaceOpenTabs.get()).toEqual([])
  })

  it('offers a needed tab once: in front only when nothing is open, and never again after it is closed', async () => {
    const { session, tabs } = await load()
    session.$selectedStoredSessionId.set('a')

    tabs.offerWorkspaceTab('changes')
    expect(tabs.$rightSidebarSection.get()).toBe('changes')
    tabs.offerWorkspaceTab('plan')
    expect(tabs.$rightSidebarSection.get()).toBe('changes')
    expect(tabs.$workspaceOpenTabs.get()).toEqual(['changes', 'plan'])

    tabs.closeWorkspaceTab('plan')
    tabs.offerWorkspaceTab('plan')
    expect(tabs.$workspaceOpenTabs.get()).toEqual(['changes'])
  })
})
