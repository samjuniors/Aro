import { useStore } from '@nanostores/react'
import { type ComponentType, type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef } from 'react'

import {
  IconBook,
  IconBrain,
  IconBranch,
  IconFolder,
  IconGit,
  IconGlobe,
  IconGrid,
  IconLayers,
  IconList,
  IconMaximize,
  IconMinimize,
  IconMore,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSummary,
  IconTerminal,
  IconTrash,
  IconX
} from '@/aro/Icons'
import type { PaneStrip } from '@/components/pane-shell/tree/renderer/track-model'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import { type Translations, useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { repoStatusForCwd } from '@/store/coding-status'
import { toggleRightSide } from '@/store/layout'
import { $reviewFiles } from '@/store/review'
import { $activeSessionId, $selectedStoredSessionId } from '@/store/session'
import { $focusedWorkspaceCwd } from '@/store/session-states'
import { $subagentsBySession } from '@/store/subagents'
import { $retainedTodosBySession, $todosBySession } from '@/store/todos'

import { openWorkspaceBrowser } from './launchpad'
import {
  $rightSidebarSection,
  $workspaceFullscreen,
  $workspaceOpenTabs,
  $workspaceRefresh,
  closeWorkspaceTab,
  type ContextSectionId,
  openWorkspaceTab,
  setRightSidebarSection
} from './store'
import { clearActiveTerminal } from './terminal/buffer'
import { createTerminal } from './terminal/terminals'

interface SectionTab {
  icon: ComponentType<{ size?: number; className?: string }>
  label: (t: Translations) => string
}

export const SECTION_TABS: Record<ContextSectionId, SectionTab> = {
  overview: { icon: IconGrid, label: t => t.aroLaunchpad.overviewLabel },
  changes: { icon: IconGit, label: t => t.aroLaunchpad.changesLabel },
  terminal: { icon: IconTerminal, label: t => t.aroLaunchpad.terminalLabel },
  files: { icon: IconFolder, label: t => t.aroLaunchpad.filesLabel },
  search: { icon: IconSearch, label: t => t.aroLaunchpad.searchLabel },
  browser: { icon: IconGlobe, label: t => t.aroLaunchpad.browserLabel },
  plan: { icon: IconSummary, label: t => t.aroLaunchpad.planLabel },
  context: { icon: IconBrain, label: t => t.aroLaunchpad.contextLabel },
  sources: { icon: IconBook, label: t => t.aroSummary.sources },
  git: { icon: IconBranch, label: t => t.aroLaunchpad.gitLabel },
  fleet: { icon: IconLayers, label: t => t.aroSummary.fleet },
  threads: { icon: IconList, label: t => t.aroShell.threads },
  launchpad: { icon: IconPlus, label: t => t.aroShell.newTab }
}

const ADDABLE = ['changes', 'browser', 'files', 'terminal'] as const

/** The number a tab carries: open steps, changed files or running agents. */
function useSectionCounts(): Partial<Record<ContextSectionId, number>> {
  const activeId = useStore($activeSessionId)
  const selectedId = useStore($selectedStoredSessionId)
  const sessionId = activeId || selectedId
  const live = useStore($todosBySession)
  const retained = useStore($retainedTodosBySession)
  const subagents = useStore($subagentsBySession)
  const repo = useStore(repoStatusForCwd(useStore($focusedWorkspaceCwd)))
  const todos = (sessionId ? (live[sessionId] ?? retained[sessionId]) : null) ?? []
  const agents = (sessionId ? subagents[sessionId] : null) ?? []

  return {
    changes: useStore($reviewFiles).length,
    fleet: agents.filter(item => item.status === 'running' || item.status === 'queued').length,
    git: repo?.changed ?? 0,
    plan: todos.filter(item => item.status === 'pending' || item.status === 'in_progress').length
  }
}

interface WorkspaceTabsProps {
  /** Bring the panel to the front when it shares its place with a page. */
  activate?: () => void
  /** False while a page docked beside these tabs is the one on screen. */
  active?: boolean
  /** The last tab closed. */
  onEmpty?: () => void
}

/** The panel's own tabs. The panel draws them alone; a zone it shares with browser pages draws them in its one strip. */
export function WorkspaceTabs({ activate, active = true, onEmpty = toggleRightSide }: WorkspaceTabsProps) {
  const { t } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  const section = useStore($rightSidebarSection)
  const openTabs = useStore($workspaceOpenTabs)
  const counts = useSectionCounts()
  const tabs: ContextSectionId[] = active && section === 'launchpad' ? [...openTabs, 'launchpad'] : openTabs
  const button = (id: ContextSectionId) => ref.current?.querySelector<HTMLElement>(`[data-workspace-tab="${id}"]`)

  // A long tab row scrolls: keep the open tab in sight.
  useEffect(() => {
    if (active) {
      button(section)?.parentElement?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    }
  }, [active, section])

  const show = (id: ContextSectionId) => {
    setRightSidebarSection(id)
    activate?.()
  }

  const close = (id: ContextSectionId) => {
    const rest = openTabs.filter(tab => tab !== id)

    if (id === 'launchpad') {
      if (rest.length) {
        setRightSidebarSection(rest.at(-1)!)
      } else {
        onEmpty()
      }

      return
    }

    closeWorkspaceTab(id)

    if (!rest.length) {
      onEmpty()

      return
    }

    const next = section === id ? rest.at(-1)! : section
    window.requestAnimationFrame(() => button(next)?.focus())
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const current = (event.target as HTMLElement).closest<HTMLElement>('[data-workspace-tab]')?.dataset.workspaceTab
    const index = tabs.indexOf(current as ContextSectionId)

    const step: Record<string, number> = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      End: tabs.length - 1,
      Home: 0
    }

    if (index < 0 || !(event.key in step)) {
      return
    }

    event.preventDefault()
    const next = tabs[step[event.key]]
    show(next)
    button(next)?.focus()
  }

  return (
    <div
      aria-label={t.aroShell.workspaceTools}
      className="workspace-tabs-scroll"
      onKeyDown={onKeyDown}
      ref={ref}
      role="group"
    >
      {tabs.map(id => {
        const { icon: Icon, label } = SECTION_TABS[id]
        const selected = active && section === id
        const name = label(t)
        const count = counts[id] ?? 0

        return (
          <div className={cn('workspace-tab', selected && 'is-active')} key={id} role="presentation">
            <button
              aria-label={name}
              aria-pressed={selected}
              className="workspace-tab-main"
              data-workspace-tab={id}
              onClick={() => show(id)}
              tabIndex={selected || (!active && id === tabs[0]) ? 0 : -1}
              type="button"
            >
              <Icon size={16} />
              <span className="workspace-tab-title">{name}</span>
              {count > 0 && <span className="workspace-tab-count">{count}</span>}
            </button>
            <button
              aria-label={id === 'launchpad' ? t.aroShell.closeNewTab : t.aroBrowser.closeTab(name)}
              className="workspace-tab-close"
              onClick={() => close(id)}
              type="button"
            >
              <IconX size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** "+": sits right after the tabs and stays put when they scroll. */
export function WorkspaceAddTab({ activate }: Pick<WorkspaceTabsProps, 'activate'>) {
  const { t } = useI18n()

  const add = (id: ContextSectionId) => {
    if (id === 'browser') {
      openWorkspaceBrowser()

      return
    }

    // The panel holds one Terminal tab, so adding Terminal while it is open means another shell inside it.
    if (id === 'terminal' && $workspaceOpenTabs.get().includes('terminal')) {
      createTerminal()
    }

    openWorkspaceTab(id)
    activate?.()
  }

  return (
    <DropdownMenu>
      <Tip label={t.aroShell.newTabTip} side="bottom">
        <DropdownMenuTrigger asChild>
          <Button aria-label={t.aroShell.newTabLaunchpad} data-aro-add-tab="" size="icon-sm" variant="ghost">
            <IconPlus size={16} />
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="start" className="aro-add-tab-menu">
        {ADDABLE.map(id => {
          const { icon: Icon, label } = SECTION_TABS[id]

          return (
            <DropdownMenuItem data-aro-add-tab-item={id} key={id} onSelect={() => add(id)}>
              <Icon size={16} />
              {label(t)}
            </DropdownMenuItem>
          )
        })}
        <DropdownMenuItem data-aro-add-tab-item="launchpad" onSelect={() => add('launchpad')}>
          <IconGrid size={16} />
          {t.aroLaunchpad.moreTools}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Panel options and full screen, for the panel's own sections. */
export function WorkspaceTabTools() {
  const { t } = useI18n()
  const section = useStore($rightSidebarSection)
  const fullscreen = useStore($workspaceFullscreen)
  const label = fullscreen ? t.aroShell.exitFullScreen : t.aroShell.fullScreen

  return (
    <div className="workspace-tab-tools">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label={t.aroShell.panelOptions} size="icon-sm" variant="ghost">
            <IconMore size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="aro-add-tab-menu">
          {section === 'terminal' && (
            <DropdownMenuItem onSelect={() => clearActiveTerminal()}>
              <IconTrash size={16} />
              {t.aroPanels.clearTerminal}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => $workspaceRefresh.set($workspaceRefresh.get() + 1)}>
            <IconRefresh size={16} />
            {t.aroShell.refreshWorkspace}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Tip label={label} side="bottom">
        <Button
          aria-label={label}
          aria-pressed={fullscreen}
          onClick={() => $workspaceFullscreen.set(!fullscreen)}
          size="icon-sm"
          variant="ghost"
        >
          {fullscreen ? <IconMinimize size={16} /> : <IconMaximize size={16} />}
        </Button>
      </Tip>
    </div>
  )
}

/** The panel's tabs for a zone that also holds browser pages or files. */
export const workspaceStrip: PaneStrip = {
  add: ({ activate }) => <WorkspaceAddTab activate={activate} />,
  tabs: ({ activate, active, leave }) => <WorkspaceTabs activate={activate} active={active} onEmpty={leave} />,
  tools: () => <WorkspaceTabTools />
}
