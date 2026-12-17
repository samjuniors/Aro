import { useStore } from '@nanostores/react'
import { atom, map } from 'nanostores'
import { useEffect, useId, useRef, useState } from 'react'

import { type ContextSectionId, openWorkspaceTab } from '@/app/right-sidebar/store'
import {
  IconChevronDown,
  IconGit,
  IconGlobe,
  IconLayers,
  IconList,
  IconMore,
  IconSummary,
  IconTerminal
} from '@/aro/Icons'
import { $paneVisible, isPaneVisible } from '@/components/pane-shell/tree/store'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { readJson, writeJson } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { $fileBrowserOpen, toggleRightSide } from '@/store/layout'
import { $paneStates } from '@/store/panes'

import { PinnedSummaryContent, summaryHasWork } from './pinned-summary-content'
import { usePinnedSummaryData } from './pinned-summary-data'

const workspaceIsOpen = () => isPaneVisible('files') || $fileBrowserOpen.get()

export interface PinnedSummaryVisibilityPreferences {
  changes: boolean
  pullRequest: boolean
  sources: boolean
  backgroundTasks: boolean
  goals: boolean
  fleet: boolean
}

export const DEFAULT_SUMMARY_PREFS: PinnedSummaryVisibilityPreferences = {
  changes: true,
  pullRequest: true,
  sources: true,
  backgroundTasks: true,
  goals: true,
  fleet: true
}

export const PINNED_SUMMARY_PREFS_KEY = 'aro.desktop.pinnedSummaryPrefs'

export const $pinnedSummaryVisibilityPrefs = atom<PinnedSummaryVisibilityPreferences>(
  readJson<PinnedSummaryVisibilityPreferences>(PINNED_SUMMARY_PREFS_KEY) ?? DEFAULT_SUMMARY_PREFS
)

export function setPinnedSummaryVisibilityPref<K extends keyof PinnedSummaryVisibilityPreferences>(
  key: K,
  value: boolean
) {
  const next = { ...$pinnedSummaryVisibilityPrefs.get(), [key]: value }
  $pinnedSummaryVisibilityPrefs.set(next)
  writeJson(PINNED_SUMMARY_PREFS_KEY, next)
}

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

/**
 * Pane width below which the 300px card can no longer sit in the gutters beside
 * the 736px reading column (736 + 2 * 300 + 16). Under it the card docks to the
 * header as a full-width sheet instead of floating over the messages.
 */
export const SUMMARY_DOCK_BELOW_PX = 1352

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
    if (busy) {
      $summaryWanted.setKey(sessionKey, true)
    }
  }, [busy, sessionKey])

  const open = (hasWork || busy || wanted) && isOverviewPanelVisible(
    sessionKey,
    fileBrowserOpen,
    workspacePct,
    toggledHidden[sessionKey] ?? false,
    forcedOpen[sessionKey] ?? false,
    manualClosed[sessionKey] ?? false
  )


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

  const panelId = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const [docked, setDocked] = useState(false)

  // Presentation only: measure the chat pane, not the window, because the
  // sidebar and workspace panel both narrow it.
  useEffect(() => {
    const screen = anchorRef.current?.closest('[data-aro-chat-screen]')

    if (!screen || typeof ResizeObserver === 'undefined') {
      return
    }

    const observer = new ResizeObserver(([entry]) => {
      setDocked((entry?.contentRect.width ?? Infinity) < SUMMARY_DOCK_BELOW_PX)
    })

    observer.observe(screen)

    return () => observer.disconnect()
  }, [])

  const handleToggle = () => {
    $summaryWanted.setKey(sessionKey, true)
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

  // Docked: the header grows by the sheet's measured height so the transcript
  // starts below it instead of sitting underneath. Instant, never animated
  // (layout property); the sheet itself still fades.
  useEffect(() => {
    const screen = anchorRef.current?.closest<HTMLElement>('[data-aro-chat-screen]')
    const sheet = sheetRef.current

    if (!screen || !sheet || !docked || !open || typeof ResizeObserver === 'undefined') {
      return
    }

    const apply = () => screen.style.setProperty('--aro-summary-dock-h', `${sheet.offsetHeight}px`)
    apply()

    const observer = new ResizeObserver(apply)
    observer.observe(sheet)

    return () => {
      observer.disconnect()
      screen.style.removeProperty('--aro-summary-dock-h')
    }
  }, [docked, open])

  const toggleCollapse = () => {
    $summaryCollapsed.setKey(sessionKey, !isCollapsed)
  }

  const openSection = (section: ContextSectionId) => {
    openWorkspaceTab(section)

    if (!workspaceIsOpen()) {
      toggleRightSide()
    }
  }

  return (
    <div className="aro-pinned-summary-anchor" data-docked={docked || undefined} ref={anchorRef}>
      {/* Work segments (rev3 prototype): always there, so the work pane is one click away. */}
      <div aria-label={t.aroSummary.workPane} className="aro-work-segments" role="group">
        <button
          aria-label={t.aroSummary.openChanges}
          className="aro-work-chip"
          data-aro-work-chip="changes"
          onClick={() => openSection('changes')}
          type="button"
        >
          <IconGit size={14} />
          <span>{t.aroSummary.changes}</span>
          {added > 0 && <span className="aro-work-chip-add">+{added}</span>}
          {removed > 0 && <span className="aro-work-chip-del">−{removed}</span>}
        </button>
        <button
          aria-label={t.aroSummary.openTerminal}
          className="aro-work-chip"
          data-aro-work-chip="terminal"
          onClick={() => openSection('terminal')}
          type="button"
        >
          <IconTerminal size={14} />
          <span>{t.aroSummary.terminal}</span>
        </button>
        <button
          aria-label={t.aroSummary.openPlan}
          className="aro-work-chip"
          data-aro-work-chip="plan"
          onClick={() => openSection('plan')}
          type="button"
        >
          <IconList size={14} />
          <span>{planTodos.length > 0 ? t.aroSummary.planProgress(planDone, planTodos.length) : t.aroSummary.plan}</span>
        </button>
      </div>
      <Tip label={open ? t.aroSummary.hide : t.aroSummary.show} side="bottom">
        <Button
          aria-controls={panelId}
          aria-expanded={open}
          aria-label={open ? t.aroSummary.hide : t.aroSummary.show}
          className={cn(open && 'bg-aro-hover text-aro-iris-soft')}
          data-aro-pinned-summary-trigger=""
          onClick={handleToggle}
          size="icon-sm"
          variant="ghost"
        >
          <IconSummary size={16} />
        </Button>
      </Tip>
      <aside
        aria-hidden={!open}
        aria-label={t.aroSummary.taskSummary}
        className={cn(
          'aro-pinned-summary shadow-aro-e2',
          isCollapsed && 'pb-3'
        )}
        id={panelId}
        inert={!open}
        ref={sheetRef}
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
            <span className="truncate font-semibold text-aro-ink text-aro-sm font-aro-sans">{title || 'Aro'}</span>
            {isCollapsed && (running > 0 || added > 0 || removed > 0) && (
              <span className="flex items-center gap-1 ml-auto text-aro-xs font-aro-mono text-aro-ink-3 pr-1">
                {running > 0 && <span className="h-1.5 w-1.5 rounded-full bg-aro-mint animate-pulse" />}
                {added > 0 && <span className="text-aro-mint">+{added}</span>}
                {removed > 0 && <span className="text-aro-rose">−{removed}</span>}
              </span>
            )}
          </button>
          <div className="flex items-center gap-0.5 shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  aria-label={t.aroSummary.customize}
                  className="text-aro-ink-4 hover:text-aro-ink"
                  size="icon-xs"
                  variant="ghost"
                >
                  <IconMore size={13} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 p-1.5 shadow-aro-e3">
                <DropdownMenuItem onSelect={() => openSection('terminal')}>
                  <IconTerminal size={16} />{t.aroSummary.openTerminal}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openSection('context')}>
                  <IconGlobe size={16} />{t.aroSummary.viewContext}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="px-2 py-1 text-aro-xs font-semibold tracking-wider uppercase text-aro-ink-4">
                  {t.aroSummary.visibleInSummary}
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1 bg-aro-line-soft/60" />
                <DropdownMenuCheckboxItem
                  checked={visPrefs.changes}
                  className="text-aro-xs text-aro-ink"
                  onCheckedChange={v => setPinnedSummaryVisibilityPref('changes', Boolean(v))}
                >
                  <span className="flex items-center gap-2">
                    <IconGit className="text-aro-ink-3 shrink-0" size={13} />
                    <span>{t.aroSummary.commitsChanges}</span>
                  </span>
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visPrefs.pullRequest}
                  className="text-aro-xs text-aro-ink"
                  onCheckedChange={v => setPinnedSummaryVisibilityPref('pullRequest', Boolean(v))}
                >
                  <span className="flex items-center gap-2">
                    <IconGit className="text-aro-ink-3 shrink-0" size={13} />
                    <span>{t.aroSummary.pullRequest}</span>
                  </span>
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visPrefs.sources}
                  className="text-aro-xs text-aro-ink"
                  onCheckedChange={v => setPinnedSummaryVisibilityPref('sources', Boolean(v))}
                >
                  <span className="flex items-center gap-2">
                    <IconGlobe className="text-aro-ink-3 shrink-0" size={13} />
                    <span>{t.aroSummary.sourcesContext}</span>
                  </span>
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visPrefs.backgroundTasks}
                  className="text-aro-xs text-aro-ink"
                  onCheckedChange={v => setPinnedSummaryVisibilityPref('backgroundTasks', Boolean(v))}
                >
                  <span className="flex items-center gap-2">
                    <IconTerminal className="text-aro-ink-3 shrink-0" size={13} />
                    <span>{t.aroSummary.backgroundTasks}</span>
                  </span>
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visPrefs.goals}
                  className="text-aro-xs text-aro-ink"
                  onCheckedChange={v => setPinnedSummaryVisibilityPref('goals', Boolean(v))}
                >
                  <span className="flex items-center gap-2">
                    <IconList className="text-aro-ink-3 shrink-0" size={13} />
                    <span>{t.aroSummary.goalsPlan}</span>
                  </span>
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visPrefs.fleet}
                  className="text-aro-xs text-aro-ink"
                  onCheckedChange={v => setPinnedSummaryVisibilityPref('fleet', Boolean(v))}
                >
                  <span className="flex items-center gap-2">
                    <IconLayers className="text-aro-ink-3 shrink-0" size={13} />
                    <span>{t.aroSummary.fleetSubagents}</span>
                  </span>
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>

          </div>
        </div>

        <div className="aro-summary-disclosure" data-open={!isCollapsed} inert={isCollapsed}>
          <div><PinnedSummaryContent added={added} completed={completed} openSection={openSection}
            prefs={visPrefs} removed={removed} running={running} sessionKey={sessionKey} /></div>
        </div>
      </aside>
    </div>
  )
}


