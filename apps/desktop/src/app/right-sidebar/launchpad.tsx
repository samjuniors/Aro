import { useStore } from '@nanostores/react'
import { ChatCircle } from '@phosphor-icons/react'
import { type ComponentType, useState } from 'react'

import {
  IconBrain,
  IconBranch,
  IconChevronDown,
  IconFolder,
  IconGit,
  IconGlobe,
  IconGrid,
  IconLayers,
  IconSearch,
  IconSummary,
  IconTerminal
} from '@/aro/Icons'
import { findGroupOfPane } from '@/components/pane-shell/tree/model'
import { $layoutTree, $newSideChatAction, moveTreePane } from '@/components/pane-shell/tree/store'
import { ActionsMenu, type MenuKit, renderActionItem } from '@/components/ui/actions-menu'
import { useI18n } from '@/i18n'
import { formatCombo } from '@/lib/keybinds/combo'
import { useKeybindHint } from '@/lib/keybinds/use-keybind-hint'
import { cn } from '@/lib/utils'
import { $rightRailActiveTabId, selectRightRailTab, setFileBrowserOpen } from '@/store/layout'
import { $browserPages, $dockedVisiblePreviewTabs, openBrowserTab } from '@/store/preview'
import { PREVIEW_TILE_PREFIX } from '@/store/preview-explicit'
import { $reviewFiles } from '@/store/review'

import { type ContextSectionId, openWorkspaceTab } from './store'

interface WorkspaceLaunchpadProps {
  browserHome?: boolean
  className?: string
  onSelectAction?: (sectionId: ContextSectionId) => void
}

interface ActionItem {
  id: string
  label: string
  /** Rebindable action whose live shortcut the row shows. */
  keybind?: string
  /** Fixed shortcut, for the one key the panel itself listens to. */
  combo?: string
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

/** The working browser, docked beside the panel's own tabs. */
export function openWorkspaceBrowser() {
  openBrowserTab()
  dockSelectedPreviewInWorkspace()
}

/** The empty side panel, like Claude's: one centred list of what can open here. */
export function WorkspaceLaunchpad({ browserHome = false, className, onSelectAction }: WorkspaceLaunchpadProps) {
  const { t } = useI18n()
  const [recentsExpanded, setRecentsExpanded] = useState(true)
  const visibleTabs = useStore($dockedVisiblePreviewTabs)
  const browserPages = useStore($browserPages)
  const sideChat = useStore($newSideChatAction)

  const recentPages = visibleTabs.filter(
    tab => tab.target.kind === 'url' && /^https?:\/\//i.test(browserPages[tab.id]?.url || tab.target.url)
  )

  const openSection = (section: ContextSectionId) => {
    if (section === 'browser') {
      if (browserHome) {
        openBrowserTab()
      } else {
        openWorkspaceBrowser()
      }
    } else {
      openWorkspaceTab(section)

      if (browserHome) {
        setFileBrowserOpen(true)
      }
    }

    onSelectAction?.(section)
  }

  const section = (id: ContextSectionId, label: string, icon: ActionItem['icon'], keybind?: string): ActionItem => ({
    action: () => openSection(id),
    icon,
    id,
    keybind,
    label
  })

  const actions: ActionItem[] = [
    { ...section('changes', t.aroLaunchpad.changesLabel, IconGit), combo: browserHome ? undefined : 'mod+shift+g' },
    section('browser', t.aroLaunchpad.browserLabel, IconGlobe, 'view.showBrowser'),
    section('files', t.aroLaunchpad.filesLabel, IconFolder, 'view.showFiles'),
    section('terminal', t.aroLaunchpad.terminalLabel, IconTerminal, 'view.showTerminal'),
    ...(sideChat ? [{ action: sideChat, icon: ChatCircle, id: 'side-chat', label: t.aroLaunchpad.sideChatLabel }] : []),
    section('fleet', t.aroLaunchpad.fleetLabel, IconLayers)
  ]

  const moreActions: ActionItem[] = [
    section('plan', t.aroLaunchpad.planLabel, IconSummary),
    section('git', t.aroLaunchpad.gitLabel, IconBranch),
    section('overview', t.aroLaunchpad.overviewLabel, IconGrid),
    section('context', t.aroLaunchpad.contextLabel, IconBrain),
    section('search', t.aroLaunchpad.searchLabel, IconSearch)
  ]

  const renderMoreTools = (kit: MenuKit) =>
    moreActions.map(({ action, icon: Icon, id, label }) =>
      renderActionItem(kit, { iconNode: <Icon size={14} />, key: id, label, onSelect: action })
    )

  return (
    <div
      className={cn('aro-workspace-launchpad flex min-h-0 flex-1 flex-col overflow-y-auto text-aro-ink', className)}
      data-browser-home={browserHome || undefined}
    >
      <div className="aro-launch-list">
        {actions.map(action => (
          <LaunchRow action={action} key={action.id} />
        ))}
        <ActionsMenu align="start" ariaLabel={t.aroLaunchpad.moreTools} items={renderMoreTools}>
          <button className="aro-launch-row" type="button">
            <IconGrid size={16} />
            <span>{t.aroLaunchpad.moreTools}</span>
            <IconChevronDown className="aro-launch-hint" size={12} />
          </button>
        </ActionsMenu>

        {recentPages.length > 0 && (
          <section className="mt-3">
            <h2>
              <button
                aria-expanded={recentsExpanded}
                className="aro-launch-row"
                onClick={() => setRecentsExpanded(value => !value)}
                type="button"
              >
                <span>{t.aroLaunchpad.openPages}</span>
                <IconChevronDown
                  aria-hidden
                  className={cn(
                    'aro-launch-hint transition-transform motion-reduce:transition-none',
                    !recentsExpanded && '-rotate-90'
                  )}
                  size={12}
                />
              </button>
            </h2>
            {recentsExpanded &&
              recentPages.map(tab => (
                <button
                  className="aro-launch-row"
                  key={tab.id}
                  onClick={() => selectRightRailTab(tab.id)}
                  type="button"
                >
                  <IconGlobe size={16} />
                  <span className="truncate">
                    {browserPages[tab.id]?.title || browserPages[tab.id]?.url || tab.target.label}
                  </span>
                </button>
              ))}
          </section>
        )}
      </div>
    </div>
  )
}

function LaunchRow({ action: { action, combo, icon: Icon, id, keybind, label } }: { action: ActionItem }) {
  const bound = useKeybindHint(keybind ?? '')
  const hint = combo ? formatCombo(combo) : bound

  return (
    <button aria-label={label} className="aro-launch-row" data-launch-action={id} onClick={action} type="button">
      <Icon size={16} />
      <span>{label}</span>
      {id === 'changes' && <ChangesStat />}
      {hint && <kbd className="aro-launch-hint">{hint}</kbd>}
    </button>
  )
}

function ChangesStat() {
  const files = useStore($reviewFiles)
  const added = files.reduce((sum, file) => sum + file.added, 0)
  const removed = files.reduce((sum, file) => sum + file.removed, 0)

  return added + removed > 0 ? (
    <span className="aro-launch-stat">
      <span className="text-aro-mint-fg">+{added}</span> <span className="text-aro-rose-fg">−{removed}</span>
    </span>
  ) : null
}
