import { useStore } from '@nanostores/react'
import { atom, map } from 'nanostores'
import { useEffect, useId, useRef, useState } from 'react'

import { SIDEBAR_COLLAPSE_MEDIA_QUERY } from '@/app/layout-constants'
import { openWorkspaceBrowser } from '@/app/right-sidebar/launchpad'
import { type ContextSectionId, openWorkspaceTab } from '@/app/right-sidebar/store'
import { $titlebarActionsSlot, TitlebarSlot } from '@/app/shell/titlebar-slots'
import { IconChevronDown, IconSummary } from '@/aro/Icons'
import { $paneVisible, isPaneVisible, revealTreePane } from '@/components/pane-shell/tree/store'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { matchesQuery } from '@/hooks/use-media-query'
import { useI18n } from '@/i18n'
import { Codecs, persistentAtom } from '@/lib/persisted'
import { cn } from '@/lib/utils'
import { $fileBrowserOpen, setFileBrowserOpen } from '@/store/layout'
import { $paneStates } from '@/store/panes'

import { PinnedSummaryContent, summaryHasWork } from './pinned-summary-content'
import { usePinnedSummaryData } from './pinned-summary-data'
import { $pinnedSummaryVisibilityPrefs } from './pinned-summary-prefs'
import { $workChipData, HeaderWorkButtons } from './work-chips'

const workspaceIsOpen = () => isPaneVisible('files') || $fileBrowserOpen.get()

/** Workspace panel width percentage of the screen (0 to 100). 0 when closed. */
export const $workspacePanelPercentage = atom<number>(0)

export const $summaryVisibility = map<Record<string, boolean>>({})
export const $summaryCollapsed = map<Record<string, boolean>>({})
export const $userToggledHiddenWhileWorkspaceOpen = map<Record<string, boolean>>({})
export const $userForcedOpen = map<Record<string, boolean>>({})
export const $manualClosedWhenWorkspaceClosed = map<Record<string, boolean>>({})
// Sessions whose card was asked for (a turn ran, or the user opened it) before any work showed up.
export const $summaryWanted = map<Record<string, boolean>>({})

// Automatically reset overrides and percentage whenever workspace panel closes
$fileBrowserOpen.listen(isOpen => {
  if (!isOpen) {
    $workspacePanelPercentage.set(0)
    $userToggledHiddenWhileWorkspaceOpen.set({})
    $userForcedOpen.set({})
    $manualClosedWhenWorkspaceClosed.set({})
  }
})

export function setWorkspacePanelPercentage(percentage: number) {
  $workspacePanelPercentage.set(Math.max(0, Math.min(100, percentage)))
}

export function resetPinnedSummaryState(sessionKey?: string) {
  $workspacePanelPercentage.set(0)

  if (sessionKey) {
    $userToggledHiddenWhileWorkspaceOpen.setKey(sessionKey, false)
    $userForcedOpen.setKey(sessionKey, false)
    $manualClosedWhenWorkspaceClosed.setKey(sessionKey, false)
    $summaryVisibility.setKey(sessionKey, true)
    $summaryCollapsed.setKey(sessionKey, false)
    $summaryWanted.setKey(sessionKey, false)
  } else {
    $userToggledHiddenWhileWorkspaceOpen.set({})
    $userForcedOpen.set({})
    $manualClosedWhenWorkspaceClosed.set({})
    $summaryVisibility.set({})
    $summaryCollapsed.set({})
    $summaryWanted.set({})
  }
}

export function measureWorkspacePercentage(): number {
  if (!workspaceIsOpen()) {
    return 0
  }

  if (typeof window === 'undefined') {
    return 0
  }

  const screenWidth = window.innerWidth || document.documentElement?.clientWidth || 1920

  if (screenWidth <= 0) {
    return 0
  }

  const el = (document.querySelector('.aro-workspace-sidebar') ||
    document.querySelector('[data-aro-context-pane="files"]')) as HTMLElement | null

  let width = 0

  if (el) {
    const rect = el.getBoundingClientRect()

    if (rect.width > 0) {
      width = rect.width
    }
  }

  const paneStates = $paneStates.get()
  const override = paneStates['file-browser']?.widthOverride ?? paneStates['files']?.widthOverride

  if (typeof override === 'number' && override > 0) {
    return (override / screenWidth) * 100
  }

  const currentPct = $workspacePanelPercentage.get()

  if (currentPct > 0) {
    return currentPct
  }

  return (520 / screenWidth) * 100
}

export function isOverviewPanelVisible(
  sessionKey: string,
  isWorkspaceOpen: boolean,
  workspacePct: number,
  toggledHiddenWhileWorkspaceOpen: boolean,
  forcedOpen: boolean,
  closedWhenWorkspaceClosed: boolean
): boolean {
  // Case 1: Workspace panel is hidden and 0 percentage
  // "but it workspace panel is hidden and 0 percentage it reapear again the overview panel dynamic panel hidden and visibilty"
  if (!isWorkspaceOpen || workspacePct <= 0) {
    if (closedWhenWorkspaceClosed) {
      return false
    }

    return true
  }

  // Case 2: Workspace panel is open and size increased by >= 25% of the screen
  // "but if the size increese by 25 percent of the screen the overviewpanel disapear"
  if (workspacePct >= 25) {
    return Boolean(forcedOpen)
  }

  // Case 3: Workspace panel is open and size is less than 25%
  // "now we have overview panel visible if i open the workspace panel so both visible"
  // "if its size is less than 25 percent of the workspace it reappear"
  // "but if overview panel hiden by toggle and workspace panel is there no change"
  if (toggledHiddenWhileWorkspaceOpen) {
    return false
  }

  return true
}

/** Chat width from which the summary docks as a column: the 280px rail plus a readable transcript. Narrower puts the card above the transcript. */
export const SUMMARY_RAIL_FROM_PX = 960

/** Docked, the rail is chrome like the sidebar: one remembered choice, not one per task. */
export const $summaryRailOpen = persistentAtom('aro.desktop.summaryRailOpen', true, Codecs.bool)

export interface PinnedSummaryProps {
  busy?: boolean
  sessionKey: string
  title: string
  running: number
  completed: number
  added: number
  removed: number
}

export function PinnedSummary({ busy = false, sessionKey, title, running, completed, added, removed }: PinnedSummaryProps) {
  const { t } = useI18n()
  const legacyWorkspaceOpen = useStore($fileBrowserOpen)
  const treeWorkspaceOpen = useStore($paneVisible('files'))
  const fileBrowserOpen = treeWorkspaceOpen || legacyWorkspaceOpen
  const workspacePct = useStore($workspacePanelPercentage)
  const toggledHidden = useStore($userToggledHiddenWhileWorkspaceOpen)
  const forcedOpen = useStore($userForcedOpen)
  const manualClosed = useStore($manualClosedWhenWorkspaceClosed)
  const collapsedMap = useStore($summaryCollapsed)
  const isCollapsed = collapsedMap[sessionKey] ?? false

  const visPrefs = useStore($pinnedSummaryVisibilityPrefs)
  const data = usePinnedSummaryData(sessionKey)
  const hasWork = summaryHasWork(data, { added, completed, removed, running })
  const planTodos = data.todos.filter(todo => todo.status !== 'cancelled')
  const planDone = planTodos.filter(todo => todo.status === 'completed').length
  // A session that has never run a turn keeps the card shut until the user asks for it.
  const wanted = useStore($summaryWanted)[sessionKey] ?? false

  useEffect(() => {
    $workChipData.set({ added, planDone, planTotal: planTodos.length, removed })
  }, [added, planDone, planTodos.length, removed])

  useEffect(() => {
    if (busy) {
      $summaryWanted.setKey(sessionKey, true)
    }
  }, [busy, sessionKey])

  const panelId = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const railOpen = useStore($summaryRailOpen)
  const [rail, setRail] = useState(false)

  // Measure the chat pane, not the window: the sidebar and workspace panel both narrow it.
  useEffect(() => {
    const screen = anchorRef.current?.closest('[data-aro-chat-screen]')

    if (!screen || typeof ResizeObserver === 'undefined') {
      return
    }

    const observer = new ResizeObserver(([entry]) => setRail((entry?.contentRect.width ?? 0) >= SUMMARY_RAIL_FROM_PX))

    observer.observe(screen)

    return () => observer.disconnect()
  }, [])

  const relevant = hasWork || busy || wanted

  const cardOpen = relevant && isOverviewPanelVisible(
    sessionKey,
    fileBrowserOpen,
    workspacePct,
    toggledHidden[sessionKey] ?? false,
    forcedOpen[sessionKey] ?? false,
    manualClosed[sessionKey] ?? false
  )

  const open = rail ? railOpen && relevant : cardOpen

  useEffect(() => {
    if (!fileBrowserOpen) {
      return
    }

    const update = () => {
      $workspacePanelPercentage.set(measureWorkspacePercentage())
    }

    update()

    let observer: ResizeObserver | null = null

    const raf = requestAnimationFrame(() => {
      update()

      const targetEl =
        (document.querySelector('.aro-workspace-sidebar') ||
          document.querySelector('[data-aro-context-pane="files"]')) as HTMLElement | null

      if (typeof ResizeObserver !== 'undefined' && targetEl && !observer) {
        observer = new ResizeObserver(() => update())
        observer.observe(targetEl)
      }
    })

    window.addEventListener('resize', update)

    const el =
      (document.querySelector('.aro-workspace-sidebar') ||
        document.querySelector('[data-aro-context-pane="files"]')) as HTMLElement | null

    if (typeof ResizeObserver !== 'undefined' && el) {
      observer = new ResizeObserver(() => {
        update()
      })
      observer.observe(el)
    }

    const unsubPaneStates = $paneStates.listen(() => {
      update()
    })

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', update)
      observer?.disconnect()
      unsubPaneStates()
    }
  }, [fileBrowserOpen])

  useEffect(() => {
    $summaryVisibility.setKey(sessionKey, open)
  }, [sessionKey, open])

  const handleToggle = () => {
    $summaryWanted.setKey(sessionKey, true)

    if (rail) {
      $summaryRailOpen.set(!open)

      return
    }

    const isWsOpen = fileBrowserOpen && workspacePct > 0

    if (open) {
      if (isWsOpen) {
        $userToggledHiddenWhileWorkspaceOpen.setKey(sessionKey, true)
        $userForcedOpen.setKey(sessionKey, false)
      } else {
        $manualClosedWhenWorkspaceClosed.setKey(sessionKey, true)
      }
    } else {
      if (isWsOpen) {
        $userToggledHiddenWhileWorkspaceOpen.setKey(sessionKey, false)

        if (workspacePct >= 25) {
          $userForcedOpen.setKey(sessionKey, true)
        }
      } else {
        $manualClosedWhenWorkspaceClosed.setKey(sessionKey, false)
      }
    }
  }

  const openSection = (section: ContextSectionId) => {
    if (section !== 'browser') {
      openWorkspaceTab(section)
    }

    setFileBrowserOpen(true)

    // Open is not in front: a browser page or file can hold the panel's place. Narrow windows slid it in above.
    if (!matchesQuery(SIDEBAR_COLLAPSE_MEDIA_QUERY)) {
      revealTreePane('files')
    }

    // After the panel is open, so the page docks inside it.
    if (section === 'browser') {
      openWorkspaceBrowser()
    }
  }

  const toggleCollapse = () => {
    $summaryCollapsed.setKey(sessionKey, !isCollapsed)
  }


  return (
    <div className="aro-pinned-summary-anchor" data-rail={rail || undefined} ref={anchorRef}>
      <TitlebarSlot slot={$titlebarActionsSlot}>
      <Tip label={open ? t.aroSummary.hide : t.aroSummary.show} side="bottom">
        <Button
          aria-controls={panelId}
          aria-expanded={open}
          aria-label={open ? t.aroSummary.hide : t.aroSummary.show}
          className={cn(open && 'bg-aro-hover text-aro-ink')}
          data-aro-pinned-summary-trigger=""
          onClick={handleToggle}
          size="icon-sm"
          variant="ghost"
        >
          <IconSummary size={16} />
        </Button>
      </Tip>
      <HeaderWorkButtons />
      </TitlebarSlot>
      <aside
        aria-hidden={!open}
        aria-label={t.aroSummary.taskSummary}
        className={cn(
          'aro-pinned-summary shadow-aro-e2',
          isCollapsed && 'pb-3'
        )}
        id={panelId}
        inert={!open}
      >
        {/* The titlebar toggle owns visibility; the card owns its disclosure. */}
        <div className="flex min-w-0 items-center justify-between gap-1.5 pb-1">
          <button
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? t.aroSummary.expand : t.aroSummary.collapse}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-start hover:opacity-85 transition-opacity cursor-pointer"
            onClick={toggleCollapse}
            type="button"
          >
            <IconChevronDown
              className={cn('shrink-0 text-aro-ink-3 transition-transform duration-aro-slow', isCollapsed && '-rotate-90')}
              size={14}
            />
            <span className="truncate font-semibold text-aro-ink text-aro-sm font-aro-sans">{title || 'OLYQA'}</span>
            {isCollapsed && (running > 0 || added > 0 || removed > 0) && (
              <span className="flex items-center gap-1 ml-auto text-aro-xs text-aro-ink-3 pr-1">
                {running > 0 && <span className="h-1.5 w-1.5 rounded-full bg-aro-mint animate-pulse" />}
                {added > 0 && <span className="text-aro-mint">+{added}</span>}
                {removed > 0 && <span className="text-aro-rose">−{removed}</span>}
              </span>
            )}
          </button>
        </div>

        <div className="aro-summary-disclosure" data-open={!isCollapsed} inert={isCollapsed}>
          <div><PinnedSummaryContent added={added} completed={completed} openSection={openSection}
            prefs={visPrefs} removed={removed} running={running} sessionKey={sessionKey} /></div>
        </div>
      </aside>
    </div>
  )
}


