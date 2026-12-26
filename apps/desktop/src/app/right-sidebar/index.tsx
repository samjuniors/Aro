import { useStore } from '@nanostores/react'
import { type ComponentProps, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { BranchBar } from '@/app/chat/work-chips'
import { ThreadsSection } from '@/aro/autopilot/ThreadsSection'
import { TreeSkeleton } from '@/components/chat/skeletons'
import { ErrorBoundary } from '@/components/error-boundary'
import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { SearchField } from '@/components/ui/search-field'
import { Tip } from '@/components/ui/tooltip'
import { useDelayedTrue } from '@/hooks/use-delayed-true'
import { useI18n } from '@/i18n'
import { normalizeOrLocalPreviewTarget } from '@/lib/local-preview'
import { cn } from '@/lib/utils'
import { refreshRepoStatus, registerRepoStatusCwd } from '@/store/coding-status'
import { $fileBrowserOpen, $panesFlipped, toggleRightSide } from '@/store/layout'
import { notifyError } from '@/store/notifications'
import { openPreview } from '@/store/preview'
import { openFolderAsProject } from '@/store/projects'
import { $focusedWorkspaceCwd } from '@/store/session-states'

import { SidebarPanelLabel } from '../shell/sidebar-label'

import { BrowserSection } from './browser-section'
import { ChangesSection } from './changes-section'
import { ContextSection } from './context-section'
import { ProjectTree } from './files/tree'
import { type TreeNode, useProjectTree } from './files/use-project-tree'
import { FleetSection } from './fleet-section'
import { GitSection } from './git-section'
import { WorkspaceLaunchpad } from './launchpad'
import { OverviewSection } from './overview-section'
import { PlanSection } from './plan-section'
import { SearchSection } from './search-section'
import { SourcesSection } from './sources-section'
import { $rightSidebarSection, $workspaceFullscreen, $workspaceRefresh, openWorkspaceTab, setRightSidebarSection } from './store'
import { watchTaskTabs } from './task-tabs'
import { TerminalSection } from './terminal-section'
import { useWorkspaceFullscreen } from './use-workspace-fullscreen'
import { SECTION_TABS, WorkspaceAddTab, WorkspaceTabs, WorkspaceTabTools } from './workspace-tab-strip'

interface RightSidebarPaneProps {
  onActivateFile: (path: string) => void
  onActivateFolder: (path: string) => void
}

export function RightSidebarPane({ onActivateFile, onActivateFolder }: RightSidebarPaneProps) {
  const { t } = useI18n()
  const r = t.rightSidebar
  const panesFlipped = useStore($panesFlipped)
  const rightSideOpen = useStore($fileBrowserOpen)
  const targetCwd = useStore($focusedWorkspaceCwd)
  const hasWorkspace = Boolean(targetCwd)
  const section = useStore($rightSidebarSection)

  useEffect(() => watchTaskTabs(), [])

  const fullscreen = useStore($workspaceFullscreen)
  const panelRef = useRef<HTMLElement>(null)
  useWorkspaceFullscreen(panelRef, fullscreen)
  useEffect(() => {
    if (!rightSideOpen) {
      $workspaceFullscreen.set(false)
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
        $workspaceFullscreen.set(false)
      }
    }

    window.addEventListener('keydown', esc, true)

    return () => window.removeEventListener('keydown', esc, true)
  }, [fullscreen])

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

  useEffect(() => $workspaceRefresh.listen(handleRefresh), [handleRefresh])

  const cwdName =
    effectiveCwd
      .split(/[\\/]+/)
      .filter(Boolean)
      .pop() ?? effectiveCwd

  const canCollapse = Object.values(openState).some(Boolean)

  const previewFile = async (path: string, line?: number) => {
    try {
      const preview = await normalizeOrLocalPreviewTarget(path, effectiveCwd || undefined)

      if (!preview) {
        throw new Error(r.couldNotPreview(path))
      }

      // A line only exists in the source view, so an HTML hit opens as source.
      openPreview(line ? { ...preview, line, renderMode: 'source' } : preview)
    } catch (error) {
      notifyError(error, r.previewUnavailable)
    }
  }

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
      {/* A zone shared with browser pages draws these in its own strip instead (aro/tabs.css). */}
      <div className="workspace-tabstrip">
        <WorkspaceTabs />
        <WorkspaceAddTab />
        <WorkspaceTabTools />
      </div>

      <BranchBar />

      {/* Workspace Body */}
      <div
        aria-label={SECTION_TABS[section].label(t)}
        className="workspace-body flex min-h-0 flex-1 flex-col overflow-hidden"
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

/** Name matches at any loaded depth, with the folders that lead to them. Never
 *  matches on the absolute path: a parent folder's name would keep every row. */
function filterTree(nodes: TreeNode[], q: string): TreeNode[] {
  return nodes.flatMap(node => {
    if (node.placeholder) {
      return []
    }

    if (node.name.toLowerCase().includes(q)) {
      return [node]
    }

    const children = filterTree(node.children ?? [], q)

    return children.length > 0 ? [{ ...node, children }] : []
  })
}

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

    return filterTree(data, fileFilter.trim().toLowerCase())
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
          <Button onClick={() => void openFolderAsProject()} size="sm" variant="outline">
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
      <SearchField
        aria-label={t.aroShell.filterFiles}
        containerClassName="mx-2.5 mb-1 shrink-0"
        onChange={setFileFilter}
        placeholder={t.aroShell.filterFiles}
        value={fileFilter}
      />
      {data.length > 0 && filteredTreeData.length === 0 ? (
        <EmptyState body={t.aroPanels.noFilterMatches} />
      ) : (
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
      )}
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
