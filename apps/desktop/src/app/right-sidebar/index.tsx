import { useStore } from '@nanostores/react'
import {
  type ComponentProps,
  type ComponentType,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import { BranchBar } from '@/app/chat/work-chips'
import { ThreadsSection } from '@/aro/autopilot/ThreadsSection'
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
  IconPanelRight,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSummary,
  IconTerminal,
  IconX
} from '@/aro/Icons'
import { TreeSkeleton } from '@/components/chat/skeletons'
import { ErrorBoundary } from '@/components/error-boundary'
import { usePaneVisible } from '@/components/pane-shell/pane-visibility'
import { isPaneVisible } from '@/components/pane-shell/tree/store'
import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import { useDelayedTrue } from '@/hooks/use-delayed-true'
import { useI18n } from '@/i18n'
import { normalizeOrLocalPreviewTarget } from '@/lib/local-preview'
import { cn } from '@/lib/utils'
import { refreshRepoStatus, registerRepoStatusCwd, repoStatusForCwd } from '@/store/coding-status'
import { $backgroundStatusBySession } from '@/store/composer-status'
import { $fileBrowserOpen, $panesFlipped, toggleRightSide } from '@/store/layout'
import { notifyError } from '@/store/notifications'
import { openPreview } from '@/store/preview'
import { openFolderAsProject } from '@/store/projects'
import { $reviewFiles } from '@/store/review'
import { $activeSessionId, $selectedStoredSessionId } from '@/store/session'
import { $focusedWorkspaceCwd } from '@/store/session-states'
import { $subagentsBySession } from '@/store/subagents'
import { $retainedTodosBySession, $todosBySession } from '@/store/todos'

import { SidebarPanelLabel } from '../shell/sidebar-label'
import { $titlebarPanelSlot, $titlebarPanelWidth, TitlebarSlot } from '../shell/titlebar-slots'

import { BrowserSection } from './browser-section'
import { ChangesSection } from './changes-section'
import { ContextSection } from './context-section'
import { ProjectTree } from './files/tree'
import { useProjectTree } from './files/use-project-tree'
import { FleetSection } from './fleet-section'
import { GitSection } from './git-section'
import { openWorkspaceBrowser, WorkspaceLaunchpad } from './launchpad'
import { OverviewSection } from './overview-section'
import { PlanSection } from './plan-section'
import { SearchSection } from './search-section'
import { SourcesSection } from './sources-section'
import {
  $rightSidebarSection,
  $workspaceOpenTabs,
  closeWorkspaceTab,
  type ContextSectionId,
  openWorkspaceTab,
  setRightSidebarSection
} from './store'
import { watchTaskTabs } from './task-tabs'
import { TerminalSection } from './terminal-section'
import { useWorkspaceFullscreen } from './use-workspace-fullscreen'

/** Title bar room a panel's tab row needs besides the window buttons: the panel toggle, the row's own buttons, one tab. */
const TITLEBAR_TABS_MIN_PX = 264

interface RightSidebarPaneProps {
  onActivateFile: (path: string) => void
  onActivateFolder: (path: string) => void
}

const SECTION_CONFIG: Record<
  ContextSectionId,
  { id: ContextSectionId; label: string; icon: ComponentType<{ size?: number; className?: string }> }
> = {
  overview: { id: 'overview', label: 'Overview', icon: IconGrid },
  changes: { id: 'changes', label: 'Changes', icon: IconGit },
  terminal: { id: 'terminal', label: 'Terminal', icon: IconTerminal },
  files: { id: 'files', label: 'Files', icon: IconFolder },
  search: { id: 'search', label: 'Search', icon: IconSearch },
  browser: { id: 'browser', label: 'Browser', icon: IconGlobe },
  plan: { id: 'plan', label: 'Plan', icon: IconSummary },
  context: { id: 'context', label: 'Context', icon: IconBrain },
  sources: { id: 'sources', label: 'Sources', icon: IconBook },
  git: { id: 'git', label: 'Git', icon: IconBranch },
  fleet: { id: 'fleet', label: 'Fleet', icon: IconLayers },
  threads: { id: 'threads', label: 'Threads', icon: IconList },
  launchpad: { id: 'launchpad', label: 'New tab', icon: IconPlus }
}

export function RightSidebarPane({ onActivateFile, onActivateFolder }: RightSidebarPaneProps) {
  const { t } = useI18n()
  const r = t.rightSidebar
  const panelId = useId()
  const panesFlipped = useStore($panesFlipped)
  const rightSideOpen = useStore($fileBrowserOpen)
  const targetCwd = useStore($focusedWorkspaceCwd)
  const hasWorkspace = Boolean(targetCwd)
  const section = useStore($rightSidebarSection)

  useEffect(() => watchTaskTabs(), [])

  const [fullscreen, setFullscreen] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  useWorkspaceFullscreen(panelRef, fullscreen)
  // Parked behind a sibling tab (the Browser) the panel keeps its box, so visibility has to be asked for.
  const paneShown = usePaneVisible()
  const tabsInTitlebar = useStore($titlebarPanelWidth) > 0

  // The tabs join the title bar only where the panel meets it: at the window's right edge, right underneath.
  // Any other spot (left side, below a split, full screen, too narrow beside the window buttons) keeps its own tab row.
  useLayoutEffect(() => {
    const host = panelRef.current?.parentElement

    if (!host) {
      return
    }

    const measure = () => {
      const header = $titlebarPanelSlot.get()?.closest('header')
      const bar = header?.getBoundingClientRect()
      const windowButtons = header ? parseFloat(getComputedStyle(header).paddingRight) || 0 : 0
      const box = host.getBoundingClientRect()

      const meets =
        bar &&
        paneShown &&
        !fullscreen &&
        box.width >= windowButtons + TITLEBAR_TABS_MIN_PX &&
        Math.abs(box.right - window.innerWidth) <= 2 &&
        Math.abs(box.top - bar.bottom) <= 2

      $titlebarPanelWidth.set(meets ? Math.max(0, Math.round(box.width)) : 0)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    window.addEventListener('resize', measure)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      $titlebarPanelWidth.set(0)
    }
  }, [fullscreen, panesFlipped, paneShown, rightSideOpen])

  useEffect(() => {
    if (!rightSideOpen) {
      setFullscreen(false)
    }
  }, [rightSideOpen])

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      // Ctrl+Shift+G / Cmd+Shift+G to toggle Changes/Review, matching OpenAI Codex Desktop
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault()
        e.stopPropagation()

        if (!rightSideOpen) {
          openWorkspaceTab('changes')
          toggleRightSide()
        } else if (section === 'changes') {
          toggleRightSide()
        } else {
          openWorkspaceTab('changes')
        }
      }
    }

    window.addEventListener('keydown', handleShortcut, true)

    return () => window.removeEventListener('keydown', handleShortcut, true)
  }, [rightSideOpen, section])

  useEffect(() => {
    if (!fullscreen) { return }

    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setFullscreen(false)
      }
    }

    window.addEventListener('keydown', esc, true)

    return () => window.removeEventListener('keydown', esc, true)
  }, [fullscreen])

  const activeSessionId = useStore($activeSessionId)
  const selectedStoredId = useStore($selectedStoredSessionId)
  const sessionId = activeSessionId || selectedStoredId
  const todosMap = useStore($todosBySession)
  const retainedMap = useStore($retainedTodosBySession)

  const activeTodos = useMemo(() => {
    const list = (sessionId ? todosMap[sessionId] ?? retainedMap[sessionId] : null) ?? []

    return list.filter(item => item.status === 'pending' || item.status === 'in_progress').length
  }, [sessionId, todosMap, retainedMap])

  const reviewFiles = useStore($reviewFiles)
  const bgStatus = useStore($backgroundStatusBySession)
  const subagents = useStore($subagentsBySession)

  const backgroundTasksCount = useMemo(() => {
    let count = 0

    if (sessionId) {
      count += (bgStatus[sessionId] ?? []).filter(i => i.state === 'running').length
      count += (subagents[sessionId] ?? []).filter(i => i.status === 'running').length
    } else {
      for (const items of Object.values(bgStatus)) {
        count += items.filter(i => i.state === 'running').length
      }

      for (const items of Object.values(subagents)) {
        count += items.filter(i => i.status === 'running').length
      }
    }

    return count
  }, [sessionId, bgStatus, subagents])

  const isDedicatedReviewVisible = isPaneVisible('review')
  useEffect(() => {
    if (isDedicatedReviewVisible && section === 'changes') {
      setRightSidebarSection('files')
    }
  }, [isDedicatedReviewVisible, section])

  const openTabs = useStore($workspaceOpenTabs)

  const handleCloseTab = (tabId: ContextSectionId, e: React.MouseEvent) => {
    e.stopPropagation()
    const nextTabs = openTabs.filter(id => id !== tabId)
    const nextSection = section === tabId ? (nextTabs.at(-1) ?? 'launchpad') : section
    closeWorkspaceTab(tabId)

    if (!nextTabs.length) {
      toggleRightSide()

      return
    }

    window.requestAnimationFrame(() => {
      document.getElementById(panelTabId(nextSection))?.focus()
    })
  }

  const panelTabId = (tabId: ContextSectionId) => panelId + '-tab-' + tabId
  const workspacePanelId = panelId + '-panel'

  // A long tab row scrolls: keep the open tab in sight.
  useEffect(() => {
    document.getElementById(`${panelId}-tab-${section}`)?.parentElement?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [panelId, section, tabsInTitlebar])

  const handleWorkspaceToolKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const currentTab = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-workspace-tab]')

    if (!currentTab) {
      return
    }

    const tabs: ContextSectionId[] = [...openTabs, 'launchpad']
    const currentIndex = tabs.indexOf(currentTab.dataset.workspaceTab as ContextSectionId)

    if (currentIndex < 0) {
      return
    }

    const nextIndex =
      event.key === 'ArrowRight'
        ? (currentIndex + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (currentIndex - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1

    if (nextIndex < 0) {
      return
    }

    const nextTab = tabs[nextIndex]
    event.preventDefault()
    setRightSidebarSection(nextTab)
    document.getElementById(panelTabId(nextTab))?.focus()
  }

  const {
    collapseAll,
    collapseNonce,
    data,
    effectiveCwd,
    loadChildren,
    openState,
    refreshRoot,
    rootError,
    rootLoading,
    setNodeOpen,
    setShowIgnored,
    showIgnored
  } = useProjectTree(hasWorkspace ? targetCwd : '')

  const activeRepoCwd = effectiveCwd || (hasWorkspace ? targetCwd : '')
  const repoStatus = useStore(repoStatusForCwd(activeRepoCwd))
  const dirtyCount = repoStatus ? (repoStatus.staged ?? 0) + (repoStatus.unstaged ?? 0) : 0

  useEffect(() => {
    if (!activeRepoCwd) {
      return
    }

    return registerRepoStatusCwd(activeRepoCwd)
  }, [activeRepoCwd])

  const handleRefresh = useCallback(() => {
    void refreshRoot()

    if (activeRepoCwd) {
      void refreshRepoStatus(activeRepoCwd)
    }
  }, [activeRepoCwd, refreshRoot])

  const cwdName =
    effectiveCwd
      .split(/[\\/]+/)
      .filter(Boolean)
      .pop() ?? effectiveCwd

  const canCollapse = Object.values(openState).some(Boolean)

  const previewFile = async (path: string) => {
    try {
      const preview = await normalizeOrLocalPreviewTarget(path, effectiveCwd || undefined)

      if (!preview) {
        throw new Error(r.couldNotPreview(path))
      }

      openPreview(preview)
    } catch (error) {
      notifyError(error, r.previewUnavailable)
    }
  }

  const tabStrip = (
    <div
      aria-label={t.aroShell.workspaceTools}
      className="workspace-tabstrip"
      onKeyDown={handleWorkspaceToolKeyDown}
      role="group"
    >
      <div className="workspace-tabs-scroll">
        {openTabs.map(tabId => {
          const config = SECTION_CONFIG[tabId]

          if (!config) {
            return null
          }

          const active = section === tabId
          const Icon = config.icon

          const runningSubagents = sessionId
            ? (subagents[sessionId] ?? []).filter(i => i.status === 'running' || i.status === 'queued').length
            : 0

          const count =
            tabId === 'plan'
              ? (activeTodos > 0 ? activeTodos : undefined)
              : tabId === 'changes'
                ? (reviewFiles.length > 0 ? reviewFiles.length : undefined)
                : tabId === 'git'
                  ? (dirtyCount > 0 ? dirtyCount : undefined)
                  : tabId === 'fleet'
                    ? (runningSubagents > 0 ? runningSubagents : undefined)
                    : undefined

          return (
            <div className={cn('workspace-tab', active && 'is-active')} key={tabId} role="presentation">
              <button
                aria-controls={workspacePanelId}
                aria-label={config.label}
                aria-pressed={active}
                className="workspace-tab-main"
                data-workspace-tab={tabId}
                id={panelTabId(tabId)}
                onClick={() => setRightSidebarSection(tabId)}
                tabIndex={active ? 0 : -1}
                type="button"
              >
                <Icon size={11} />
                <span className="workspace-tab-title">{config.label}</span>
                {count !== undefined && count > 0 && (
                  <span className="ml-1 rounded-full bg-aro-hover px-1 text-aro-xs text-aro-ink-3">
                    {count}
                  </span>
                )}
              </button>
              <button
                aria-label={`Close ${config.label}`}
                className="workspace-tab-close"
                onClick={e => handleCloseTab(tabId, e)}
                type="button"
              >
                <IconX size={10} />
              </button>
            </div>
          )
        })}

        {/* Active Blank Tab Shape when on Launchpad */}
        {section === 'launchpad' && (
          <div
            className="workspace-tab is-active animate-in fade-in slide-in-from-left-2 duration-aro-mid"
            role="presentation"
          >
            <button
              aria-controls={workspacePanelId}
              aria-label={t.aroShell.newTab}
              aria-pressed={true}
              className="workspace-tab-main"
              data-workspace-tab="launchpad"
              id={panelTabId('launchpad')}
              tabIndex={0}
              type="button"
            >
              <IconPlus size={14} />
              <span className="workspace-tab-title">{t.aroShell.newTab}</span>
            </button>
            <button
              aria-label={t.aroShell.closeNewTab}
              className="workspace-tab-close"
              onClick={e => {
                e.stopPropagation()

                if (openTabs.length > 0) {
                  setRightSidebarSection(openTabs[openTabs.length - 1])
                } else {
                  toggleRightSide()
                }
              }}
              type="button"
            >
              <IconX size={10} />
            </button>
          </div>
        )}

      </div>

      {/* Keep Add visible even when the existing tabs need to scroll. */}
      <div className="flex shrink-0 items-center gap-1 pr-1">
        {/* Like Claude: "+" adds one of the work tabs; open tabs show in the strip with a close button. */}
        <DropdownMenu>
          <Tip label={t.aroShell.newTabTip} side="bottom">
            <DropdownMenuTrigger asChild>
              <button aria-label={t.aroShell.newTabLaunchpad} className="workspace-tab-new" data-aro-add-tab="" type="button">
                <IconPlus size={14} />
              </button>
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent align="start" className="aro-add-tab-menu">
            {(['changes', 'browser', 'files', 'terminal'] as const).map(id => {
              const Icon = SECTION_CONFIG[id].icon

              return (
                <DropdownMenuItem data-aro-add-tab-item={id} key={id} onSelect={() => (id === 'browser' ? openWorkspaceBrowser() : openWorkspaceTab(id))}>
                  <Icon size={16} />
                  {SECTION_CONFIG[id].label}
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        <Tip label={fullscreen ? 'Exit full screen · Esc' : 'Full screen workspace tool'} side="bottom">
          <button
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen workspace tool'}
            aria-pressed={fullscreen}
            className={cn('workspace-panel-full', fullscreen && 'is-on')}
            onClick={() => setFullscreen(v => !v)}
            type="button"
          >
            {fullscreen ? <IconMinimize size={12} /> : <IconMaximize size={12} />}
          </button>
        </Tip>
        <Tip label={t.aroShell.refreshWorkspace} side="bottom">
          <button
            aria-label={t.aroShell.refreshWorkspace}
            className="workspace-tab-toolbar"
            data-aro-refresh-tool=""
            onClick={handleRefresh}
            type="button"
          >
            <IconRefresh size={12} />
          </button>
        </Tip>
        <Tip label={t.aroShell.closeWorkspaceTip} side="bottom">
          <button
            aria-label={t.aroShell.closeWorkspace}
            className="workspace-tab-toolbar"
            onClick={() => {
              setFullscreen(false)
              toggleRightSide()
            }}
            type="button"
          >
            <IconPanelRight size={13} />
          </button>
        </Tip>
      </div>
    </div>
  )

  return (
    <aside
      aria-label={r.aria}
      className={cn(
        'aro-workspace-sidebar before:pointer-events-none relative flex h-full w-full min-w-0 flex-col overflow-hidden border-(--ui-stroke-secondary) bg-(--ui-sidebar-surface-background) text-(--ui-text-tertiary)',
        panesFlipped
          ? 'border-r shadow-pane-edge-r'
          : 'border-l shadow-pane-edge-l',
        fullscreen && 'is-fullscreen'
      )}
      popover={fullscreen ? 'manual' : undefined}
      ref={panelRef}
    >
      {tabsInTitlebar ? <TitlebarSlot slot={$titlebarPanelSlot}>{tabStrip}</TitlebarSlot> : tabStrip}

      <BranchBar />

      {/* Workspace Body */}
      <div
        aria-labelledby={panelTabId(section)}
        className="workspace-body flex min-h-0 flex-1 flex-col overflow-hidden"
        id={workspacePanelId}
        role="region"
        tabIndex={0}
      >
        {section === 'overview' && <OverviewSection />}
        {section === 'files' && (
          <FilesystemTab
            canCollapse={canCollapse}
            collapseNonce={collapseNonce}
            cwd={effectiveCwd}
            cwdName={cwdName}
            data={data}
            error={rootError}
            hasWorkspace={hasWorkspace}
            loading={rootLoading}
            onActivateFile={onActivateFile}
            onActivateFolder={onActivateFolder}
            onCollapseAll={collapseAll}
            onLoadChildren={loadChildren}
            onNodeOpenChange={setNodeOpen}
            onPreviewFile={previewFile}
            onRefresh={handleRefresh}
            onToggleShowIgnored={() => setShowIgnored(!showIgnored)}
            openState={openState}
            showIgnored={showIgnored}
          />
        )}
        {section === 'changes' && <ChangesSection />}
        {section === 'terminal' && <TerminalSection />}
        {section === 'search' && <SearchSection onPreviewFile={previewFile} />}
        {section === 'browser' && <BrowserSection />}
        {section === 'plan' && <PlanSection />}
        {section === 'context' && <ContextSection />}
        {section === 'sources' && <SourcesSection onActivateFile={previewFile} />}
        {section === 'git' && <GitSection />}
        {section === 'fleet' && <FleetSection />}
        {section === 'threads' && <ThreadsSection />}
        {section === 'launchpad' && <WorkspaceLaunchpad />}
      </div>
    </aside>
  )
}

interface FilesystemTabProps extends FileTreeBodyProps {
  canCollapse: boolean
  cwdName: string
  hasWorkspace: boolean
  onCollapseAll: () => void
  onRefresh: () => void
  onToggleShowIgnored: () => void
  showIgnored: boolean
}

// Sidebar palette + hover-reveal: header actions stay reachable while moving
// from the project label to the action buttons.
const HEADER_ACTION_CLASS =
  'text-sidebar-foreground/70 hover:bg-sidebar-accent! hover:text-sidebar-accent-foreground! focus-visible:bg-sidebar-accent! focus-visible:text-sidebar-accent-foreground! focus-visible:ring-sidebar-ring'

const HEADER_ACTION_LABEL_REVEAL = `${HEADER_ACTION_CLASS} pointer-events-none opacity-0 transition-opacity focus-visible:pointer-events-auto focus-visible:opacity-100 group-focus-within/project-header:pointer-events-auto group-focus-within/project-header:opacity-100 group-hover/project-header:pointer-events-auto group-hover/project-header:opacity-100`

function FilesystemTab({
  canCollapse,
  collapseNonce,
  cwd,
  cwdName,
  data,
  error,
  hasWorkspace,
  loading,
  onActivateFile,
  onActivateFolder,
  onCollapseAll,
  onLoadChildren,
  onNodeOpenChange,
  onPreviewFile,
  onRefresh,
  onToggleShowIgnored,
  openState,
  showIgnored
}: FilesystemTabProps) {
  const { t } = useI18n()
  const r = t.rightSidebar

  const [fileFilter, setFileFilter] = useState('')

  const filteredTreeData = useMemo(() => {
    if (!fileFilter.trim()) { return data }
    const q = fileFilter.toLowerCase()

    return data.filter(node => node.name.toLowerCase().includes(q) || node.id.toLowerCase().includes(q))
  }, [data, fileFilter])

  // No working directory (a bare/detached chat) → no tree, but keep a way back
  // into a folder (#53004): the projects paradigm removed the old folder picker,
  // which stranded global sessions on a dead-end "No project open" pane. The
  // affordance is the project-shaped one — ⌘O's open-folder-as-project flow,
  // which upserts/enters the project and anchors a fresh session at the picked
  // folder — entirely decoupled from $currentCwd.
  if (!hasWorkspace) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-col items-center justify-center gap-2 p-6 text-center border-b border-aro-line-soft">
          <SidebarPanelLabel className="pl-0 text-(--ui-text-quaternary)">{r.noProjectOpen}</SidebarPanelLabel>
          <Button className="h-7 gap-1.5 text-aro-sm" onClick={() => void openFolderAsProject()} size="sm" variant="outline">
            <Codicon name="folder-opened" size="0.8125rem" />
            {r.openFolder}
          </Button>
        </div>
        <WorkspaceLaunchpad onSelectAction={setRightSidebarSection} />
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightSidebarSectionHeader>
        <div className="flex min-w-0 flex-1">
          <span className="min-w-0 truncate text-aro-sm font-medium text-(--ui-text-secondary)">{cwdName}</span>
        </div>
        <Tip label={showIgnored ? r.hideIgnored : r.showIgnored}>
          <Button
            aria-label={showIgnored ? r.hideIgnored : r.showIgnored}
            aria-pressed={showIgnored}
            // Stays visible while active: the tree is showing more than the
            // repo does, and that has to be legible without hovering.
            className={showIgnored ? HEADER_ACTION_CLASS : HEADER_ACTION_LABEL_REVEAL}
            onClick={onToggleShowIgnored}
            size="icon-xs"
            variant="ghost"
          >
            <Codicon name={showIgnored ? 'eye' : 'eye-closed'} size="0.8125rem" />
          </Button>
        </Tip>
        <Tip label={r.collapseAll}>
          <Button
            aria-label={r.collapseAll}
            className={cn(HEADER_ACTION_CLASS, !canCollapse && 'pointer-events-none opacity-0')}
            disabled={!canCollapse}
            onClick={onCollapseAll}
            size="icon-xs"
            variant="ghost"
          >
            <Codicon name="collapse-all" size="0.8125rem" />
          </Button>
        </Tip>
      </RightSidebarSectionHeader>
      <div className="px-2.5 py-1.5 border-b border-aro-line-soft bg-aro-well/30">
        <div className="flex items-center gap-1.5 rounded-control border border-aro-line/50 bg-aro-well px-2 py-1 text-aro-ink-4 focus-within:border-aro-iris focus-within:text-aro-ink">
          <IconSearch className="shrink-0" size={11} />
          <input
            className="w-full bg-transparent text-aro-sm text-aro-ink outline-none placeholder:text-aro-ink-4"
            onChange={e => setFileFilter(e.target.value)}
            placeholder={t.aroShell.filterFiles}
            type="text"
            value={fileFilter}
          />
          {fileFilter && (
            <button className="hover:text-aro-ink" onClick={() => setFileFilter('')} type="button">
              <IconX size={10} />
            </button>
          )}
        </div>
      </div>
      <FileTreeBody
        collapseNonce={collapseNonce}
        cwd={cwd}
        data={filteredTreeData}
        error={error}
        loading={loading}
        onActivateFile={onActivateFile}
        onActivateFolder={onActivateFolder}
        onLoadChildren={onLoadChildren}
        onNodeOpenChange={onNodeOpenChange}
        onPreviewFile={onPreviewFile}
        onRetry={onRefresh}
        openState={openState}
      />
    </div>
  )
}

export function RightSidebarSectionHeader({ children, className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('group/project-header flex h-7 shrink-0 items-center px-2.5', className)} {...props}>
      {children}
    </div>
  )
}

interface FileTreeBodyProps {
  collapseNonce: number
  cwd: string
  data: ReturnType<typeof useProjectTree>['data']
  error: string | null
  loading: boolean
  onActivateFile: (path: string) => void
  onActivateFolder: (path: string) => void
  onLoadChildren: (id: string) => void | Promise<void>
  onNodeOpenChange: (id: string, open: boolean) => void
  onPreviewFile?: (path: string) => void
  /** Force-reload the root. The hook also auto-retries while errored, so this
   *  is the impatient-user path. */
  onRetry?: () => void
  openState: ReturnType<typeof useProjectTree>['openState']
}

function FileTreeBody({
  collapseNonce,
  cwd,
  data,
  error,
  loading,
  onActivateFile,
  onActivateFolder,
  onLoadChildren,
  onNodeOpenChange,
  onPreviewFile,
  onRetry,
  openState
}: FileTreeBodyProps) {
  const { t } = useI18n()
  const r = t.rightSidebar
  // Stay blank for a beat, then skeleton — so a fast project switch doesn't
  // flash a jarring loading state.
  const showSkeleton = useDelayedTrue(loading && data.length === 0)

  if (!cwd) {
    return <EmptyState body={r.noProjectBody} title={r.noProjectTitle} />
  }

  if (error) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
        <EmptyState body={r.unreadableBody(error)} title={r.unreadableTitle} />
        {onRetry && (
          <button
            className="text-aro-xs font-medium text-muted-foreground transition hover:text-foreground"
            onClick={onRetry}
            type="button"
          >
            {r.tryAgain}
          </button>
        )}
      </div>
    )
  }

  if (loading && data.length === 0) {
    return showSkeleton ? <FileTreeLoadingState /> : <div className="min-h-0 flex-1" />
  }

  if (data.length === 0) {
    return <EmptyState body={r.emptyBody} title={r.emptyTitle} />
  }

  return (
    <ErrorBoundary
      fallback={({ reset }) => (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
          <EmptyState body={r.treeErrorBody} title={r.treeErrorTitle} />
          <button
            className="text-aro-xs font-medium text-muted-foreground transition hover:text-foreground"
            onClick={reset}
            type="button"
          >
            {r.tryAgain}
          </button>
        </div>
      )}
      key={cwd}
      label="file-tree"
    >
      <ProjectTree
        collapseNonce={collapseNonce}
        cwd={cwd}
        data={data}
        onActivateFile={onActivateFile}
        onActivateFolder={onActivateFolder}
        onLoadChildren={onLoadChildren}
        onNodeOpenChange={onNodeOpenChange}
        onPreviewFile={onPreviewFile}
        openState={openState}
      />
    </ErrorBoundary>
  )
}

function FileTreeLoadingState() {
  const { t } = useI18n()

  return (
    <div aria-label={t.rightSidebar.loadingTree} className="min-h-0 flex-1" role="status">
      <TreeSkeleton />
    </div>
  )
}

// Terse pane empty state ("No files" / "No diffs"): the panel label itself —
// same uppercase/tracking + dither dot — just muted instead of theme-primary,
// centered. Shared by the file tree and review panes so both read identically.
export function PaneEmptyState({ label }: { label: string }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-4">
      <SidebarPanelLabel className="pl-0 text-(--ui-text-quaternary)">{label}</SidebarPanelLabel>
    </div>
  )
}

// Richer empty/error state (title + body) for the file tree's read failures.
export function EmptyState({ body, title }: { body: string; title?: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-4 text-center">
      {title && <div className="text-aro-md font-medium text-foreground">{title}</div>}
      <div className="text-aro-sm text-pretty text-muted-foreground">{body}</div>
    </div>
  )
}
