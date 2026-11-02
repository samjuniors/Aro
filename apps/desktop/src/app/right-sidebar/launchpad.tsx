import { type ComponentType, useCallback, useMemo, useState } from 'react'

import {
  IconArrowLeft,
  IconArrowRight,
  IconBrain,
  IconBranch,
  IconChatGpt,
  IconChevronDown,
  IconChevronRight,
  IconCodex,
  IconFolder,
  IconGit,
  IconGlobe,
  IconGrid,
  IconLayers,
  IconList,
  IconMore,
  IconNotion,
  IconRefresh,
  IconSearch,
  IconSpark,
  IconTerminal,
  IconX
} from '@/aro/Icons'
import { $newSideChatAction } from '@/components/pane-shell/tree/store'
import { cn } from '@/lib/utils'

import { type ContextSectionId, openWorkspaceTab } from './store'

interface WorkspaceLaunchpadProps {
  className?: string
  onSelectAction?: (sectionId: ContextSectionId) => void
}

interface ActionItem {
  id: string
  label: string
  detail?: string
  shortcut?: string
  icon: ComponentType<{ size?: number; className?: string }>
  action: () => void
}

export function WorkspaceLaunchpad({ className, onSelectAction }: WorkspaceLaunchpadProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [showMoreTools, setShowMoreTools] = useState(false)
  const [recentsExpanded, setRecentsExpanded] = useState(true)

  const handleOpenSection = useCallback(
    (section: ContextSectionId) => {
      openWorkspaceTab(section)
      onSelectAction?.(section)
    },
    [onSelectAction]
  )

  const primaryActions: ActionItem[] = useMemo(() => {
    return [
      {
        action: () => handleOpenSection('changes'),
        detail: 'Inspect uncommitted changes and git diffs',
        icon: IconGit,
        id: 'changes',
        label: 'Changes',
        shortcut: 'Ctrl+Shift+G'
      },
      {
        action: () => handleOpenSection('terminal'),
        detail: 'Open interactive shell or powershell session',
        icon: IconTerminal,
        id: 'terminal',
        label: 'Terminal',
        shortcut: 'Ctrl+`'
      },
      {
        action: () => handleOpenSection('files'),
        detail: 'Browse workspace project files and directories',
        icon: IconFolder,
        id: 'files',
        label: 'Files',
        shortcut: 'Ctrl+P'
      },
      {
        action: () => {
          const sideChat = $newSideChatAction.get()

          if (sideChat) {
            sideChat()
          } else {
            handleOpenSection('files')
          }
        },
        detail: 'Open a secondary conversation side-by-side with active chat',
        icon: IconSpark,
        id: 'side-chat',
        label: 'Side Chat',
        shortcut: 'Ctrl+Alt+S'
      }
    ]
  }, [handleOpenSection])

  const secondaryActions: ActionItem[] = useMemo(() => {
    return [
      {
        action: () => handleOpenSection('fleet'),
        detail: 'Monitor background agent workers and delegations',
        icon: IconLayers,
        id: 'fleet',
        label: 'Fleet & Subagents'
      },
      {
        action: () => handleOpenSection('plan'),
        detail: 'Tasks, steps, and goal execution list',
        icon: IconList,
        id: 'plan',
        label: 'Plan'
      },
      {
        action: () => handleOpenSection('git'),
        detail: 'Commit log, branches, and repository status',
        icon: IconBranch,
        id: 'git',
        label: 'Git History'
      },
      {
        action: () => handleOpenSection('browser'),
        detail: 'In-app web browser and live previews',
        icon: IconGlobe,
        id: 'browser',
        label: 'Browser'
      },
      {
        action: () => handleOpenSection('overview'),
        detail: 'Turn execution summary, touched files ledger',
        icon: IconSpark,
        id: 'overview',
        label: 'Overview'
      },
      {
        action: () => handleOpenSection('context'),
        detail: 'Context window, MCP connectors, and memory',
        icon: IconBrain,
        id: 'context',
        label: 'Context'
      },
      {
        action: () => handleOpenSection('search'),
        detail: 'Find text patterns across files',
        icon: IconSearch,
        id: 'search',
        label: 'Search'
      }
    ]
  }, [handleOpenSection])

  const allActions = useMemo(() => {
    return [...primaryActions, ...secondaryActions]
  }, [primaryActions, secondaryActions])

  const filteredActions = useMemo(() => {
    if (!searchQuery.trim()) {
      return allActions
    }

    const q = searchQuery.toLowerCase().trim()

    return allActions.filter(
      item => item.label.toLowerCase().includes(q) || (item.detail && item.detail.toLowerCase().includes(q))
    )
  }, [allActions, searchQuery])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (searchQuery.startsWith('http://') || searchQuery.startsWith('https://') || searchQuery.includes('localhost')) {
        handleOpenSection('browser')

        return
      }

      if (filteredActions.length > 0) {
        filteredActions[0].action()
      }
    }
  }

  return (
    <div className={cn('aro-workspace-launchpad flex min-h-0 flex-1 flex-col overflow-y-auto bg-aro-void text-aro-ink', className)}>
      {/* Sub-bar / Navigation matching screenshot */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-aro-line-soft/40 px-3 py-2 bg-aro-sunken/40">
        <button
          aria-label="Back"
          className="flex h-6 w-6 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
          disabled
          type="button"
        >
          <IconArrowLeft size={13} />
        </button>
        <button
          aria-label="Forward"
          className="flex h-6 w-6 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
          disabled
          type="button"
        >
          <IconArrowRight size={13} />
        </button>
        <button
          aria-label="Refresh"
          className="flex h-6 w-6 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
          onClick={() => {}}
          type="button"
        >
          <IconRefresh size={13} />
        </button>

        {/* Search or URL pill input */}
        <div className="relative flex flex-1 items-center gap-2 rounded-full border border-aro-line/60 bg-aro-well/80 px-3 py-1 transition-[border-color,box-shadow] focus-within:border-aro-iris focus-within:ring-1 focus-within:ring-aro-iris/30">
          <input
            aria-label="Search workspace tools"
            className="w-full min-w-0 bg-transparent text-xs text-aro-ink placeholder:text-aro-ink-4 outline-none"
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search workspace tools…"
            type="text"
            value={searchQuery}
          />
          {searchQuery && (
            <button
              className="text-aro-ink-4 hover:text-aro-ink transition-colors cursor-pointer"
              onClick={() => setSearchQuery('')}
              type="button"
            >
              <IconX size={12} />
            </button>
          )}
        </div>

        <button
          aria-label="More workspace options"
          className="flex h-6 w-6 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
          type="button"
        >
          <IconMore size={14} />
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 px-4 py-4 space-y-5">
        {searchQuery.trim() ? (
          /* Filtered search results */
          <div className="flex flex-col gap-0.5">
            {filteredActions.length > 0 ? (
              filteredActions.map(action => (
                <button
                  className="group flex items-center justify-between rounded-control px-3 py-2 text-left transition-colors hover:bg-aro-hover cursor-pointer"
                  key={action.id}
                  onClick={action.action}
                  type="button"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <action.icon className="text-aro-ink-3 shrink-0 group-hover:text-aro-iris-soft transition-colors" size={15} />
                    <span className="text-sm font-medium text-aro-ink">{action.label}</span>
                  </div>
                  <IconChevronRight className="text-aro-ink-4 opacity-0 transition-opacity group-hover:opacity-100 shrink-0" size={13} />
                </button>
              ))
            ) : (
              <p aria-live="polite" className="px-3 py-2 text-center text-xs text-aro-ink-4" role="status">
                No workspace tools match “{searchQuery.trim()}”.
              </p>
            )}
          </div>
        ) : (
          /* Normal Dashboard Layout matching screenshot */
          <>
            {/* Tools Section */}
            <div>
              <div className="mb-1.5 px-1 font-semibold text-xs text-aro-ink-3" data-slot="workspace-section-heading">Tools</div>
              <div className="space-y-0.5" data-slot="workspace-launch-grid">
                {primaryActions.map(action => (
                  <button
                    className="group flex w-full items-center justify-between rounded-control px-2.5 py-1.5 text-start transition-colors hover:bg-aro-hover/70 cursor-pointer"
                    data-slot="workspace-launch-action"
                    key={action.id}
                    onClick={action.action}
                    type="button"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <action.icon className="text-aro-ink-3 shrink-0 group-hover:text-aro-ink transition-colors" size={15} />
                      <span className="text-xs font-medium text-aro-ink">{action.label}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {action.shortcut && (
                        <span className="rounded-control bg-aro-hover/80 px-1.5 py-0.5 font-aro-mono text-aro-xs text-aro-ink-4">
                          {action.shortcut}
                        </span>
                      )}
                      {action.id === 'terminal' && (
                        <span className="text-aro-ink-4 hover:text-aro-ink p-0.5">
                          <IconMore size={12} />
                        </span>
                      )}
                    </div>
                  </button>
                ))}

                {/* More Tools Toggle */}
                <button
                  className="group flex w-full items-center justify-between rounded-control px-2.5 py-1.5 text-start transition-colors hover:bg-aro-hover/70 cursor-pointer"
                  data-slot="workspace-launch-action"
                  onClick={() => setShowMoreTools(v => !v)}
                  type="button"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IconGrid className="text-aro-ink-3 shrink-0 group-hover:text-aro-ink transition-colors" size={15} />
                    <span className="text-xs font-medium text-aro-ink">More tools...</span>
                  </div>
                  <IconChevronDown
                    className={cn('text-aro-ink-4 transition-transform duration-200', showMoreTools && 'rotate-180')}
                    size={12}
                  />
                </button>

                {showMoreTools && (
                  <div className="pl-6 space-y-0.5 pt-0.5 animate-in fade-in duration-150">
                    {secondaryActions.map(action => (
                      <button
                        className="group flex w-full items-center justify-between rounded-control px-2.5 py-1.5 text-start transition-colors hover:bg-aro-hover/70 cursor-pointer"
                        key={action.id}
                        onClick={action.action}
                        type="button"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <action.icon className="text-aro-ink-3 shrink-0 group-hover:text-aro-ink transition-colors" size={14} />
                          <span className="text-xs text-aro-ink">{action.label}</span>
                        </div>
                        <IconChevronRight className="text-aro-ink-4 opacity-0 group-hover:opacity-100 transition-opacity" size={12} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Suggested Section matching screenshot */}
            <div>
              <div className="mb-2 px-1 font-semibold text-xs text-aro-ink-3" data-slot="workspace-section-heading">Suggested</div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  className="flex flex-col items-center justify-center gap-2 rounded-panel border border-aro-line-soft/60 bg-aro-sunken/60 p-3 text-center transition-colors hover:bg-aro-hover/80 hover:border-aro-line cursor-pointer"
                  onClick={() => handleOpenSection('browser')}
                  type="button"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-control bg-aro-well text-aro-ink">
                    <IconChatGpt size={18} />
                  </div>
                  <span className="truncate text-aro-xs font-medium text-aro-ink max-w-full">
                    ChatGPT for Ch...
                  </span>
                </button>

                <button
                  className="flex flex-col items-center justify-center gap-2 rounded-panel border border-aro-line-soft/60 bg-aro-sunken/60 p-3 text-center transition-colors hover:bg-aro-hover/80 hover:border-aro-line cursor-pointer"
                  onClick={() => handleOpenSection('overview')}
                  type="button"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-control bg-aro-well text-aro-ink">
                    <IconCodex size={18} />
                  </div>
                  <span className="truncate text-aro-xs font-medium text-aro-ink max-w-full">
                    Using Codex wi...
                  </span>
                </button>

                <button
                  className="flex flex-col items-center justify-center gap-2 rounded-panel border border-aro-line-soft/60 bg-aro-sunken/60 p-3 text-center transition-colors hover:bg-aro-hover/80 hover:border-aro-line cursor-pointer"
                  onClick={() => handleOpenSection('browser')}
                  type="button"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-control bg-aro-well text-aro-ink">
                    <IconNotion size={18} />
                  </div>
                  <span className="truncate text-aro-xs font-medium text-aro-ink max-w-full">
                    Notion
                  </span>
                </button>
              </div>
            </div>

            {/* Recents Section matching screenshot */}
            <div>
              <button
                className="flex w-full items-center justify-between mb-1.5 px-1 font-semibold text-xs text-aro-ink-3 hover:text-aro-ink transition-colors cursor-pointer"
                data-slot="workspace-section-heading"
                onClick={() => setRecentsExpanded(v => !v)}
                type="button"
              >
                <span>Recents</span>
                <IconChevronDown className={cn('transition-transform duration-200', !recentsExpanded && '-rotate-90')} size={12} />
              </button>

              {recentsExpanded && (
                <div className="space-y-1">
                  <button
                    className="flex w-full items-center justify-between rounded-control px-2.5 py-2 text-start transition-colors hover:bg-aro-hover/70 cursor-pointer"
                    onClick={() => handleOpenSection('browser')}
                    type="button"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-aro-well text-aro-ink-3">
                        <IconGlobe size={13} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-aro-ink font-mono">127.0.0.1:5175</div>
                        <div className="text-aro-xs text-aro-ink-4">Website</div>
                      </div>
                    </div>
                    <span className="text-aro-xs font-mono text-aro-ink-4">22 Oct</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
