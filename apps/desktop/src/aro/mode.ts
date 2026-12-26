import { atom } from 'nanostores'

import { SIDEBAR_COLLAPSE_MEDIA_QUERY } from '@/app/layout-constants'
import { PANE_TOGGLE_REVEAL_EVENT } from '@/components/pane-shell'
import { findGroupOfPane } from '@/components/pane-shell/tree/model'
import { $layoutTree, isPaneVisible, paneRootSide, restoreTreePane } from '@/components/pane-shell/tree/store'
import { matchesQuery } from '@/hooks/use-media-query'
import { setSidebarOpen, sidebarSide, toggleSidebarOpen } from '@/store/layout'

const paneIds = { code: 'sessions', bots: 'hermes-bots:pane' }

export type AroProductMode = keyof typeof paneIds

function getInitialMode(): AroProductMode {
  try {
    const mode = localStorage.getItem('aro.productMode')

    return mode === 'bots' || mode === 'agent' ? 'bots' : 'code'
  } catch {
    return 'code'
  }
}

let restoreBotsOnStartup = getInitialMode() === 'bots'

// The active sidebar tab determines mode, even when the sidebar is collapsed.
// The Bots plugin owns the separate chat scope once it has a bot or group.
export const $aroProductMode = atom<AroProductMode>('code')

function revealNarrowWorkspace(paneId: string, mode: 'open' | 'toggle') {
  window.dispatchEvent(new CustomEvent(PANE_TOGGLE_REVEAL_EVENT, { detail: { id: paneId, mode } }))
}

export function toggleAroSidebar(): void {
  if (matchesQuery(SIDEBAR_COLLAPSE_MEDIA_QUERY)) {
    revealNarrowWorkspace(paneIds[$aroProductMode.get()], 'toggle')
  } else {
    toggleSidebarOpen()
  }
}

export function setAroProductMode(mode: AroProductMode): void {
  restoreBotsOnStartup = false
  const paneId = paneIds[mode]
  restoreTreePane(paneId)

  if (!isPaneVisible(paneId)) {
    return
  }

  $aroProductMode.set(mode)

  if (matchesQuery(SIDEBAR_COLLAPSE_MEDIA_QUERY)) {
    requestAnimationFrame(() => {
      if ($aroProductMode.get() === mode) {
        revealNarrowWorkspace(paneId, 'open')
      }
    })
  } else if (mode === 'bots' && paneRootSide(paneId) === sidebarSide()) {
    setSidebarOpen(true)
  }

  try {
    localStorage.setItem('aro.productMode', mode)
  } catch {
    // The workspace switch still works when storage is unavailable.
  }
}

$layoutTree.subscribe(tree => {
  if (!tree) {
    return
  }

  const bots = findGroupOfPane(tree, paneIds.bots)

  if (restoreBotsOnStartup && bots) {
    if (bots.active === paneIds.bots) {
      restoreBotsOnStartup = false
    } else {
      // Adoption can publish the tree before its current mutation is done.
      queueMicrotask(() => {
        if (!restoreBotsOnStartup) {
          return
        }

        restoreBotsOnStartup = false
        restoreTreePane(paneIds.bots)
      })
    }
  }

  $aroProductMode.set(bots?.active === paneIds.bots ? 'bots' : 'code')
})
