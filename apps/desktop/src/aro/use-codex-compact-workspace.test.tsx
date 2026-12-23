import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { $layoutTree } from '@/components/pane-shell/tree/store'
import { $sidebarOpen, setSidebarOpen } from '@/store/layout'
import { $paneStates, setPaneWidthOverride } from '@/store/panes'

import { useCodexCompactWorkspace } from './use-codex-compact-workspace'

vi.mock('@/hooks/use-media-query', async importOriginal => ({ ...(await importOriginal()), useMediaQuery: () => true }))

const originalTree = $layoutTree.get()
const originalSidebarOpen = $sidebarOpen.get()
const originalWidth = $paneStates.get().files?.widthOverride
const originalAroUi = window.document.documentElement.dataset.aroUi
const originalPalette = window.document.documentElement.dataset.theme

afterEach(() => {
  cleanup()
  $layoutTree.set(originalTree)
  setSidebarOpen(originalSidebarOpen)
  setPaneWidthOverride('files', originalWidth)

  if (originalAroUi === undefined) {
    delete window.document.documentElement.dataset.aroUi
  } else {
    window.document.documentElement.dataset.aroUi = originalAroUi
  }

  if (originalPalette === undefined) {
    delete window.document.documentElement.dataset.theme
  } else {
    window.document.documentElement.dataset.theme = originalPalette
  }
})

function CompactLayout() {
  useCodexCompactWorkspace()

  return null
}

it('makes room for tools and restores only a sidebar that it temporarily closed', async () => {
  window.document.documentElement.dataset.aroUi = 'true'

  for (const name of ['codex', 'obsidian', 'daylight']) {
    window.document.documentElement.dataset.theme = name

    for (const originallyOpen of [true, false]) {
      act(() => {
        setSidebarOpen(originallyOpen)
        setPaneWidthOverride('files', 700)
        $layoutTree.set({ type: 'group', id: 'tools', panes: ['files'], active: 'files' })
      })
      const view = render(<CompactLayout />)
      await waitFor(() => expect($sidebarOpen.get()).toBe(false))
      expect($paneStates.get().files?.widthOverride).toBeLessThanOrEqual((window.innerWidth - 52) / 2)

      act(() => $layoutTree.set({ type: 'group', id: 'chat', panes: ['workspace'], active: 'workspace' }))
      await waitFor(() => expect($sidebarOpen.get()).toBe(originallyOpen))
      expect($paneStates.get().files?.widthOverride).toBe(700)
      view.unmount()
    }
  }
})
