import { useStore } from '@nanostores/react'
import { useMemo, useState } from 'react'

import { $workspaceOpenTabs, openWorkspaceTab } from '@/app/right-sidebar/store'
import { $titlebarActionsSlot, $titlebarTitleSlot, TitlebarSlot } from '@/app/shell/titlebar-slots'
import { IconBranch, IconMore, IconPanelRight } from '@/aro/Icons'
import { $paneVisible } from '@/components/pane-shell/tree/store'
import { Codicon } from '@/components/ui/codicon'
import { Tip, TipKeybindLabel } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { NEW_SESSION_TITLE, sessionTitle } from '@/lib/chat-runtime'
import { isMacPlatform } from '@/lib/platform'
import { cn } from '@/lib/utils'
import { repoStatusForCwd } from '@/store/coding-status'
import { $fileBrowserOpen, $pinnedSessionIds, toggleRightSide } from '@/store/layout'
import { $profiles } from '@/store/profile'
import { $sessions, sessionMatchesStoredId, sessionPinId } from '@/store/session'
import { $subagentsBySession } from '@/store/subagents'
import { isAuxiliaryWindow } from '@/store/windows'
import { useTheme } from '@/themes'

import { PinnedSummary } from './pinned-summary'
import { ProfileTag } from './profile-tag'
import { SessionActionsMenu } from './sidebar/session-actions-menu'

export interface SessionHeaderProps {
  activeSessionId: null | string
  busy?: boolean
  cwd?: null | string
  isRoutedSessionView: boolean
  messagesEmpty?: boolean
  onDeleteSelectedSession: () => void
  onToggleSelectedPin: () => void
  selectedSessionId: null | string
}

export function resolveProjectDisplayName(cwd?: string | null, fallback?: string): string {
  if (!cwd) {
    return fallback || 'OLYQA'
  }

  const normalized = cwd.replace(/\\/g, '/').replace(/\/+$/, '')
  const segments = normalized.split('/').filter(Boolean)
  const last = segments.at(-1) || 'OLYQA'

  if (
    (last.toLowerCase() === 'desktop' || last.toLowerCase() === 'web') &&
    segments.length >= 2 &&
    (segments.at(-2)?.toLowerCase() === 'apps' || segments.at(-2)?.toLowerCase() === 'packages')
  ) {
    return segments.at(-3) || 'OLYQA'
  }

  return last || fallback || 'OLYQA'
}

export function SessionHeader({
  activeSessionId,
  busy,
  cwd,
  isRoutedSessionView,
  messagesEmpty = true,
  onDeleteSelectedSession,
  onToggleSelectedPin,
  selectedSessionId
}: SessionHeaderProps) {
  const { t } = useI18n()
  const { themeName } = useTheme()
  const sessions = useStore($sessions)
  const pinnedSessionIds = useStore($pinnedSessionIds)
  const legacyFileBrowserOpen = useStore($fileBrowserOpen)
  const treeFileBrowserOpen = useStore($paneVisible('files'))
  const fileBrowserOpen = legacyFileBrowserOpen || treeFileBrowserOpen
  const profiles = useStore($profiles)
  const hostedInTitlebar = Boolean(useStore($titlebarTitleSlot))
  const $repoStatus = repoStatusForCwd(cwd)
  const repoStatus = useStore($repoStatus)

  const [search, setSearch] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const subagents = useStore($subagentsBySession)

  const sessionId = selectedSessionId || activeSessionId

  const activeStoredSession =
    ((selectedSessionId || activeSessionId) &&
      sessions.find(session => sessionMatchesStoredId(session, selectedSessionId || activeSessionId || ''))) ||
    null

  const hasChat = !messagesEmpty || Boolean(busy)

  const isEmptyDraft =
    (!activeStoredSession || activeStoredSession.id.startsWith('draft_')) &&
    [selectedSessionId, activeSessionId].filter(Boolean).every(id => id!.startsWith('draft_')) &&
    messagesEmpty &&
    !busy

  const title = activeStoredSession ? sessionTitle(activeStoredSession) : NEW_SESSION_TITLE
  const showSessionSwitcher = Boolean(activeStoredSession && !activeStoredSession.id.startsWith('draft_'))
  const newFullViewShortcut = isMacPlatform() ? '⌘N' : 'Ctrl+N'

  const showProfileTag = profiles.length > 1 && Boolean(activeStoredSession)

  const selectedIsPinned = activeStoredSession
    ? pinnedSessionIds.includes(sessionPinId(activeStoredSession))
    : selectedSessionId
      ? pinnedSessionIds.includes(selectedSessionId)
      : false

  const filteredSessions = useMemo(() => {
    if (!search.trim()) {
      return sessions.slice(0, 15)
    }

    const q = search.toLowerCase().trim()

    return sessions
      .filter(s => {
        const t = sessionTitle(s).toLowerCase()

        return t.includes(q) || s.id.toLowerCase().includes(q)
      })
      .slice(0, 20)
  }, [sessions, search])

  if (isAuxiliaryWindow()) {
    return null
  }

  const branch = repoStatus?.branch

  const openWorkspaceNewTab = () => {
    // Like Claude's new session: the panel never opens on a blank tab.
    if (!$workspaceOpenTabs.get().length) {
      openWorkspaceTab('terminal')
    }

    if (!fileBrowserOpen) {
      toggleRightSide()
    }
  }

  return (
    <header
      className={cn(
        'z-20 flex items-center justify-between',
        isEmptyDraft
          ? 'pointer-events-none absolute inset-x-0 top-0 h-0 overflow-visible px-2.5'
          : 'relative h-[44px] shrink-0 border-b border-aro-line-soft bg-aro-base/85 px-2.5 backdrop-blur-xl'
      )}
      data-aro-session-header=""
      data-aro-session-header-mode={isEmptyDraft ? 'corner-tabs-only' : 'session'}
      data-titlebar-hosted={hostedInTitlebar ? '' : undefined}
    >
      {isEmptyDraft && hostedInTitlebar && (
        <TitlebarSlot slot={$titlebarTitleSlot}>
          <span className="aro-draft-title">{t.aroSidebar.newTask}</span>
        </TitlebarSlot>
      )}
      {!isEmptyDraft && (
        <TitlebarSlot slot={$titlebarTitleSlot}>
          <div className="flex min-w-0 items-center gap-1.5" data-aro-chat-title="">
            {showProfileTag && <ProfileTag className="mr-1 shrink-0" profile={activeStoredSession?.profile} />}

            {/* Codex-style title: the task, then its project. Switching tasks lives in the sidebar. */}
            {showSessionSwitcher && (
              <div className="aro-session-title flex max-w-[460px] min-w-0 items-center gap-2 px-1.5 py-1">
                <span className="min-w-0 truncate text-aro-md font-medium text-aro-ink" title={title}>
                  {title}
                </span>
                {busy && (
                  <span aria-label={t.aroShell.working} className="aro-session-working" role="status">
                    <Codicon className="aro-summary-spin" name="loading" />
                  </span>
                )}
                {cwd && (
                  <span className="shrink-0 truncate text-aro-md text-aro-ink-3">{resolveProjectDisplayName(cwd)}</span>
                )}
              </div>
            )}

            <SessionActionsMenu
              align="start"
              onDelete={selectedSessionId ? onDeleteSelectedSession : undefined}
              onPin={selectedSessionId ? onToggleSelectedPin : undefined}
              pinned={selectedIsPinned}
              profile={activeStoredSession?.profile}
              sessionId={selectedSessionId || activeSessionId || ''}
              sideOffset={8}
              title={title}
            >
              <button
                aria-label={t.aroShell.sessionActions}
                className="flex size-7 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink"
                data-slot="chat-actions-trigger"
                type="button"
              >
                <IconMore size={13} />
              </button>
            </SessionActionsMenu>

            {branch && (
              <span className="aro-session-branch hidden items-center gap-1 text-aro-xs text-aro-ink-4 lg:flex">
                <IconBranch size={10} />
                <span className="truncate max-w-[120px]">{branch}</span>
              </span>
            )}
          </div>
        </TitlebarSlot>
      )}

      <div className="flex shrink-0 items-center gap-1.5 ml-auto" data-slot="chat-header-actions">
        {!isEmptyDraft && hasChat && (
          <PinnedSummary
            added={repoStatus?.added ?? 0}
            busy={Boolean(busy)}
            completed={
              ((activeSessionId && subagents[activeSessionId]) || (sessionId && subagents[sessionId]) || []).filter(
                agent => agent.status === 'completed'
              ).length
            }
            removed={repoStatus?.removed ?? 0}
            running={
              ((activeSessionId && subagents[activeSessionId]) || (sessionId && subagents[sessionId]) || []).filter(
                agent => agent.status === 'running' || agent.status === 'queued'
              ).length
            }
            sessionKey={activeStoredSession?.id || sessionId || 'draft'}
            title={resolveProjectDisplayName(cwd, title)}
          />
        )}

        {/* A fresh draft has no summary, so this is its one way into the side panel and back out. */}
        {isEmptyDraft && (
          <TitlebarSlot slot={$titlebarActionsSlot}>
            <Tip label={<TipKeybindLabel actionId="view.toggleRightSidebar" text={t.zones.newTab} />} side="bottom">
              <button
                aria-label={`${t.zones.newTab} · ${t.aroSummary.togglePanel}`}
                aria-pressed={fileBrowserOpen}
                className="aro-header-icon pointer-events-auto"
                data-aro-new-tab-menu=""
                data-aro-panel-toggle=""
                data-tour="right-pane-toggle"
                onClick={fileBrowserOpen ? () => toggleRightSide() : openWorkspaceNewTab}
                type="button"
              >
                <IconPanelRight size={16} />
              </button>
            </Tip>
          </TitlebarSlot>
        )}
      </div>
    </header>
  )
}
