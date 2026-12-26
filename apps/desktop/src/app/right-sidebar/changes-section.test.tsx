import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { $layoutTree } from '@/components/pane-shell/tree/store'
import { $fileBrowserOpen } from '@/store/layout'
import { $reviewFiles, $reviewScopeCwd } from '@/store/review'
import { $busy, $currentCwd, $selectedStoredSessionId, $workspaceCwdOwner } from '@/store/session'
import { $workspaceChangeTick } from '@/store/workspace-events'

import { ChangesSection } from './changes-section'
import { $rightSidebarSection } from './store'

// Keep the real workspace resolver and review reader; replace only the IPC
// boundary and the expensive diff renderer.
vi.mock('./review', () => ({ ReviewPane: () => null }))

const bridge = window.hermesDesktop
const layout = $layoutTree.get()

afterEach(() => {
  cleanup()
  window.hermesDesktop = bridge
  $busy.set(false)
  $fileBrowserOpen.set(false)
  $layoutTree.set(layout)
  $currentCwd.set('')
  $reviewScopeCwd.set(null)
  $reviewFiles.set([])
})

it('loads the focused repository on open, follows A to B to A, and refreshes after work', async () => {
  const list = vi.fn(async (cwd: string) => ({
    files: [{ path: `${cwd.split('/').at(-1)}.ts`, status: 'modified', staged: false, added: 1, removed: 0 }]
  }))

  window.hermesDesktop = { git: { review: { list } } } as unknown as NonNullable<Window['hermesDesktop']>

  $fileBrowserOpen.set(false)
  $layoutTree.set({ type: 'group', id: 'workspace-tools', panes: ['files'], active: 'files' })
  $rightSidebarSection.set('changes')
  $selectedStoredSessionId.set(null)
  $workspaceCwdOwner.set(null)
  $busy.set(false)
  $currentCwd.set('/repo-a')
  render(<ChangesSection />)

  for (const cwd of ['/repo-a', '/repo-b', '/repo-a']) {
    act(() => $currentCwd.set(cwd))
    await waitFor(() => expect($reviewFiles.get().map(file => file.path)).toEqual([`${cwd.split('/').at(-1)}.ts`]))
    expect(list.mock.lastCall?.[0]).toBe(cwd)
  }

  const calls = list.mock.calls.length
  act(() => {
    $busy.set(true)
  })
  act(() => {
    $busy.set(false)
    $workspaceChangeTick.set($workspaceChangeTick.get() + 1)
  })
  await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(calls))
  expect(list.mock.lastCall?.[0]).toBe($currentCwd.get())
})
