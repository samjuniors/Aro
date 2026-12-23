import { useStore } from '@nanostores/react'
import { type ComponentType, useCallback, useMemo, useState } from 'react'

import {
  IconArrowLeft,
  IconArrowRight,
  IconBrain,
  IconBranch,
  IconChevronDown,
  IconChevronRight,
  IconFolder,
  IconGit,
  IconGlobe,
  IconGrid,
  IconLayers,
  IconList,
  IconMore,
  IconRefresh,
  IconSearch,
  IconSpark,
  IconTerminal,
  IconX
} from '@/aro/Icons'
import { findGroupOfPane } from '@/components/pane-shell/tree/model'
import { $layoutTree, $newSideChatAction, moveTreePane } from '@/components/pane-shell/tree/store'
import { ActionsMenu, type MenuKit, renderActionItem } from '@/components/ui/actions-menu'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { $rightRailActiveTabId, selectRightRailTab, setFileBrowserOpen } from '@/store/layout'
import { $browserPages, $dockedVisiblePreviewTabs, openBrowserTab, openPreview } from '@/store/preview'
import { PREVIEW_TILE_PREFIX } from '@/store/preview-explicit'

import { type ContextSectionId, openWorkspaceTab } from './store'

interface WorkspaceLaunchpadProps {
  browserHome?: boolean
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

function dockSelectedPreviewInWorkspace() {
  const tree = $layoutTree.get()
  const selected = $rightRailActiveTabId.get()
  const workspace = tree && findGroupOfPane(tree, 'files')

  if (!tree || !workspace || !selected) {
    return
  }

  const paneId = `${PREVIEW_TILE_PREFIX}:${selected}`
  const preview = findGroupOfPane(tree, paneId)

  if (preview && preview.id !== workspace.id) {
    moveTreePane(paneId, { groupId: workspace.id, pos: 'center' })
  }
}

export function WorkspaceLaunchpad({ browserHome = false, className, onSelectAction }: WorkspaceLaunchpadProps) {
  const { t } = useI18n()
  const [searchQuery, setSearchQuery] = useState('')
  const [recentsExpanded, setRecentsExpanded] = useState(true)
  const visibleTabs = useStore($dockedVisiblePreviewTabs)
  const browserPages = useStore($browserPages)

  const recentPages = visibleTabs.filter(
    tab => tab.target.kind === 'url' && /^https?:\/\//i.test(browserPages[tab.id]?.url || tab.target.url)
  )

  const handleOpenSection = useCallback(
    (section: ContextSectionId) => {
      if (section === 'browser') {
        openBrowserTab()

        if (!browserHome) {
          dockSelectedPreviewInWorkspace()
        }
      } else {
        openWorkspaceTab(section)

        if (browserHome) {
          setFileBrowserOpen(true)
        }
      }

      onSelectAction?.(section)
    },
    [browserHome, onSelectAction]
  )

  const primaryActions: ActionItem[] = useMemo(() => {
    return [
      {
        action: () => handleOpenSection('changes'),
        detail: t.aroLaunchpad.changesDetail,
        icon: IconGit,
        id: 'changes',
        label: t.aroLaunchpad.changesLabel,
        shortcut: 'Ctrl+Shift+G'
      },
      {
        action: () => handleOpenSection('terminal'),
        detail: t.aroLaunchpad.terminalDetail,
        icon: IconTerminal,
        id: 'terminal',
        label: t.aroLaunchpad.terminalLabel,
        shortcut: 'Ctrl+`'
      },
      {
        action: () => handleOpenSection('files'),
        detail: t.aroLaunchpad.filesDetail,
        icon: IconFolder,
        id: 'files',
        label: t.aroLaunchpad.filesLabel,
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
        detail: t.aroLaunchpad.sideChatDetail,
        icon: IconSpark,
        id: 'side-chat',
        label: t.aroLaunchpad.sideChatLabel,
        shortcut: 'Ctrl+Alt+S'
      }
    ]
  }, [handleOpenSection, t])

  const secondaryActions: ActionItem[] = useMemo(() => {
    return [
      {
        action: () => handleOpenSection('fleet'),
        detail: t.aroLaunchpad.fleetDetail,
        icon: IconLayers,
        id: 'fleet',
        label: t.aroLaunchpad.fleetLabel
      },
      {
        action: () => handleOpenSection('plan'),
        detail: t.aroLaunchpad.planDetail,
        icon: IconList,
        id: 'plan',
        label: t.aroLaunchpad.planLabel
      },
      {
        action: () => handleOpenSection('git'),
        detail: t.aroLaunchpad.gitDetail,
        icon: IconBranch,
        id: 'git',
        label: t.aroLaunchpad.gitLabel
      },
      {
        action: () => handleOpenSection('browser'),
        detail: t.aroLaunchpad.browserDetail,
        icon: IconGlobe,
        id: 'browser',
        label: t.aroLaunchpad.browserLabel
      },
      {
        action: () => handleOpenSection('overview'),
        detail: t.aroLaunchpad.overviewDetail,
        icon: IconSpark,
        id: 'overview',
        label: t.aroLaunchpad.overviewLabel
      },
      {
        action: () => handleOpenSection('context'),
        detail: t.aroLaunchpad.contextDetail,
        icon: IconBrain,
        id: 'context',
        label: t.aroLaunchpad.contextLabel
      },
      {
        action: () => handleOpenSection('search'),
        detail: t.aroLaunchpad.searchDetail,
        icon: IconSearch,
        id: 'search',
        label: t.aroLaunchpad.searchLabel
      }
    ]
  }, [handleOpenSection, t])

  const renderMoreTools = (kit: MenuKit) =>
    secondaryActions.map(({ action, icon: Icon, id, label }) =>
      renderActionItem(kit, { iconNode: <Icon size={14} />, key: id, label, onSelect: action })
    )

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
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      const query = searchQuery.trim()
      const address = /^localhost(?::\d+)?(?:[/?#]|$)/i.test(query) ? `http://${query}` : query
      const url = /^https?:\/\//i.test(address) ? URL.parse(address) : null

      if (url) {
        openPreview({ kind: 'url', label: url.hostname, source: url.href, url: url.href })
        dockSelectedPreviewInWorkspace()
        onSelectAction?.('browser')

        return
      }

      if (filteredActions.length > 0) {
        filteredActions[0].action()
      }
    }
  }

  return (
    <div
      className={cn(
        'aro-workspace-launchpad flex min-h-0 flex-1 flex-col overflow-y-auto bg-aro-void text-aro-ink',
        className
      )}
      data-browser-home={browserHome || undefined}
    >
      {!browserHome && (
        <div
          className="aro-browser-toolbar flex shrink-0 items-center gap-1.5 border-b border-aro-line-soft/40 px-3 py-2 bg-aro-sunken/40"
          data-slot="workspace-launch-toolbar"
        >
          <div className="aro-browser-navigation">
            <button
              aria-label={t.aroLaunchpad.back}
              className="flex h-6 w-6 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
              disabled
              type="button"
            >
              <IconArrowLeft size={13} />
            </button>
            <button
              aria-label={t.aroLaunchpad.forward}
              className="flex h-6 w-6 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
              disabled
              type="button"
            >
              <IconArrowRight size={13} />
            </button>
            <button
              aria-label={t.aroLaunchpad.refresh}
              className="flex h-6 w-6 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
              onClick={() => {
                setSearchQuery('')
                setRecentsExpanded(true)
              }}
              type="button"
            >
              <IconRefresh size={13} />
            </button>
          </div>

          {/* Search or URL pill input */}
          <div className="workspace-launch-address relative flex flex-1 items-center gap-2 rounded-full border border-aro-line/60 bg-aro-well/80 px-3 py-1 transition-[border-color,box-shadow] focus-within:border-aro-iris focus-within:ring-1 focus-within:ring-aro-iris/30">
            <input
              aria-label={t.aroLaunchpad.searchAria}
              className="w-full min-w-0 bg-transparent text-aro-sm text-aro-ink placeholder:text-aro-ink-4 outline-none"
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t.aroLaunchpad.searchPlaceholder}
              type="text"
              value={searchQuery}
            />
            {searchQuery && (
              <button
                aria-label={t.aroLaunchpad.clearSearch}
                className="text-aro-ink-4 hover:text-aro-ink transition-colors cursor-pointer"
                onClick={() => setSearchQuery('')}
                type="button"
              >
                <IconX size={12} />
              </button>
            )}
          </div>

          <ActionsMenu ariaLabel="More workspace options" items={renderMoreTools}>
            <button
              aria-label={t.aroLaunchpad.moreOptions}
              className="aro-browser-options-trigger grid shrink-0 place-items-center"
              type="button"
            >
              <IconMore size={14} />
            </button>
          </ActionsMenu>
        </div>
      )}

      <div className="flex-1 px-4 py-4 space-y-5" data-slot="workspace-launch-content">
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
                    <action.icon
                      className="text-aro-ink-3 shrink-0 group-hover:text-aro-iris-soft transition-colors"
                      size={15}
                    />
                    <span className="min-w-0 text-aro-md font-medium wrap-anywhere text-aro-ink">{action.label}</span>
                  </div>
                  <IconChevronRight
                    className="text-aro-ink-4 opacity-0 transition-opacity group-hover:opacity-100 shrink-0"
                    size={13}
                  />
                </button>
              ))
            ) : (
              <p aria-live="polite" className="px-3 py-2 text-center text-aro-sm text-aro-ink-4" role="status">
                No workspace tools match “{searchQuery.trim()}”.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Tools Section */}
            <section>
              <h2 className="mb-2 px-2.5 text-aro-md font-medium text-aro-ink" data-slot="workspace-section-heading">
                Tools
              </h2>
              <div className="grid gap-1" data-slot="workspace-launch-grid">
                {primaryActions.map(action => (
                  <button
                    className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 py-1.5 text-start transition-colors hover:bg-aro-hover/70"
                    data-slot="workspace-launch-action"
                    key={action.id}
                    onClick={action.action}
                    type="button"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <action.icon
                        className="text-aro-ink-3 shrink-0 group-hover:text-aro-ink transition-colors"
                        size={15}
                      />
                      <span className="min-w-0 text-aro-md font-medium wrap-anywhere text-aro-ink">{action.label}</span>
                    </div>
                    {action.shortcut && (
                      <kbd className="shrink-0 rounded-control bg-aro-hover/80 px-1.5 py-0.5 font-sans text-aro-xs text-aro-ink-3">
                        {action.shortcut}
                      </kbd>
                    )}
                  </button>
                ))}

                <ActionsMenu align="end" ariaLabel="More tools" items={renderMoreTools}>
                  <button
                    className="flex w-full items-center justify-between rounded-control px-2.5 py-1.5 text-start"
                    data-slot="workspace-launch-action"
                    type="button"
                  >
                    <span className="flex min-w-0 items-center gap-2.5 text-aro-md font-medium">
                      <IconGrid className="shrink-0 text-aro-ink-3" size={15} />
                      More tools…
                    </span>
                    <IconChevronDown className="shrink-0 text-aro-ink-3" size={12} />
                  </button>
                </ActionsMenu>
              </div>
            </section>

            <section data-slot="workspace-launch-suggested">
              <h2 className="mb-2 px-2.5 text-aro-md font-medium text-aro-ink" data-slot="workspace-section-heading">
                Suggested
              </h2>
              <div className="grid grid-cols-4 gap-2" data-slot="workspace-launch-suggestions">
                {secondaryActions
                  .filter(({ id }) => ['overview', 'context', 'git', 'search'].includes(id))
                  .map(action => (
                    <button
                      className="workspace-browser-suggestion"
                      key={action.id}
                      onClick={action.action}
                      type="button"
                    >
                      <action.icon size={30} />
                      <span className="truncate">{action.label}</span>
                    </button>
                  ))}
              </div>
            </section>

            {recentPages.length > 0 && (
              <section>
                <h2 className="mb-2 text-aro-md font-medium text-aro-ink" data-slot="workspace-section-heading">
                  <button
                    aria-expanded={recentsExpanded}
                    className="flex w-full cursor-pointer items-center justify-between rounded-control px-2.5 text-start hover:bg-aro-hover"
                    onClick={() => setRecentsExpanded(value => !value)}
                    type="button"
                  >
                    <span>{t.aroLaunchpad.openPages}</span>
                    <IconChevronDown aria-hidden className={cn('shrink-0 transition-transform motion-reduce:transition-none', !recentsExpanded && '-rotate-90')} size={12} />
                  </button>
                </h2>
                {recentsExpanded &&
                  recentPages.map(tab => (
                    <button
                      className="workspace-browser-recent"
                      key={tab.id}
                      onClick={() => selectRightRailTab(tab.id)}
                      type="button"
                    >
                      <IconGlobe className="shrink-0" size={14} />
                      <span className="truncate">
                        {browserPages[tab.id]?.title || browserPages[tab.id]?.url || tab.target.label}
                      </span>
                    </button>
                  ))}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
