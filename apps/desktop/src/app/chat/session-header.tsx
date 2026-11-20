import { useStore } from '@nanostores/react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { openSession } from '@/app/open-session'
import { openWorkspaceTab } from '@/app/right-sidebar/store'
import { NEW_CHAT_ROUTE } from '@/app/routes'
import {
  IconBranch,
  IconChevronDown,
  IconMore,
  IconPanelRight,
  IconPlus,
  IconSearch
} from '@/aro/Icons'
import { formatMessageTimestamp } from '@/components/assistant-ui/thread/timestamp'
import { $paneVisible } from '@/components/pane-shell/tree/store'
import { Codicon } from '@/components/ui/codicon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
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
    return fallback || 'Aro'
  }

  const normalized = cwd.replace(/\\/g, '/').replace(/\/+$/, '')
  const segments = normalized.split('/').filter(Boolean)
  const last = segments.at(-1) || 'Aro'

  if (
    (last.toLowerCase() === 'desktop' || last.toLowerCase() === 'web') &&
    segments.length >= 2 &&
    (segments.at(-2)?.toLowerCase() === 'apps' || segments.at(-2)?.toLowerCase() === 'packages')
  ) {
    return segments.at(-3) || 'Aro'
  }

  return last || fallback || 'Aro'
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
  const navigate = useNavigate()
  const { t } = useI18n()
  const { themeName } = useTheme()
  const sessions = useStore($sessions)
  const pinnedSessionIds = useStore($pinnedSessionIds)
  const legacyFileBrowserOpen = useStore($fileBrowserOpen)
  const treeFileBrowserOpen = useStore($paneVisible('files'))
  const fileBrowserOpen = legacyFileBrowserOpen || treeFileBrowserOpen
  const profiles = useStore($profiles)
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
    openWorkspaceTab('launchpad')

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
    >
      {!isEmptyDraft && (
        <div className="flex min-w-0 items-center gap-1.5">
          {showProfileTag && <ProfileTag className="mr-1 shrink-0" profile={activeStoredSession?.profile} />}

          {/* Keep the blank draft header clear; stored chats can switch history here. */}
          {showSessionSwitcher && (
            <DropdownMenu onOpenChange={setDropdownOpen} open={dropdownOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  className={cn(
                    'aro-session-title group flex max-w-[420px] min-w-0 cursor-pointer items-center gap-2 rounded-control px-1.5 py-1 transition-colors hover:bg-aro-hover',
                    dropdownOpen && 'bg-aro-hover'
                  )}
                  type="button"
                >
                  <Codicon className="aro-session-project-icon" name="folder" />
                  <span
                    className={cn(
                      'aro-session-status-dot size-[7px] shrink-0 rounded-full',
                      busy
                        ? 'animate-aro-breathe bg-aro-cyan'
                        : activeStoredSession
                          ? 'bg-aro-mint'
                          : 'bg-aro-line-strong'
                    )}
                  />
                  <span className="min-w-0 truncate text-aro-md font-medium text-aro-ink" title={title}>{title}</span>
                  {busy && <span aria-label="Working" className="aro-session-working" role="status"><Codicon className="aro-summary-spin" name="loading" /></span>}
                  <IconChevronDown
                    className="aro-session-switcher-chevron shrink-0 text-aro-ink-4 opacity-70 transition-transform group-hover:translate-y-px"
                    size={11}
                  />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="start" className="w-[320px] p-1.5 sm:w-[360px]">
                <div className="relative mb-1 px-1 pt-1">
                  <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-3 -translate-y-1/2 text-aro-ink-4" />
                  <input
                    aria-label="Search chat history"
                    autoFocus
                    className="h-7 w-full rounded-control border border-aro-line-soft bg-aro-sunken pr-2 pl-7 text-aro-md text-aro-ink placeholder:text-aro-ink-3 focus:border-aro-iris/50 focus:outline-none"
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Search history…"
                    value={search}
                  />
                </div>

                <DropdownMenuLabel>Recent chats</DropdownMenuLabel>

                <div className="aro-scroll-thin max-h-[280px] overflow-y-auto">
                  {filteredSessions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-aro-sm text-aro-ink-3">
                      No sessions found
                    </div>
                  ) : (
                    filteredSessions.map(s => {
                      const sTitle = sessionTitle(s)
                      const isActive = activeStoredSession && sessionMatchesStoredId(s, activeStoredSession.id)

                      const time = s.last_active
                        ? formatMessageTimestamp(new Date(s.last_active * 1000), t.assistant.thread)
                        : ''

                      return (
                        <DropdownMenuItem
                          className={cn(
                            'flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-aro-md transition-colors',
                            isActive
                              ? 'bg-aro-raise text-aro-ink font-medium'
                              : 'text-aro-ink-2 hover:bg-aro-hover hover:text-aro-ink'
                          )}
                          key={s.id}
                          onClick={() => {
                            setDropdownOpen(false)
                            openSession(s.id, navigate)
                          }}
                        >
                          <span
                            className={cn(
                              'size-1.5 shrink-0 rounded-full',
                              isActive ? 'bg-aro-cyan' : 'bg-aro-line-strong'
                            )}
                          />
                          <span className="min-w-0 flex-1 truncate">{sTitle}</span>
                          {time && <span className="shrink-0 text-aro-sm tabular-nums text-aro-ink-3">{time}</span>}
                        </DropdownMenuItem>
                      )
                    })
                  )}
                </div>

                <DropdownMenuSeparator className="my-1 bg-aro-line-soft" />

                <DropdownMenuItem
                  className="flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-xs text-aro-iris-soft transition-colors hover:bg-aro-hover hover:text-aro-iris"
                  onClick={() => {
                    setDropdownOpen(false)
                    navigate(NEW_CHAT_ROUTE)
                  }}
                >
                  <IconPlus className="shrink-0" size={12} />
                  <span className="flex-1 font-medium">New session</span>
                  <span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-4 opacity-70">⌘N</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {branch && (
            <span className="aro-session-branch hidden items-center gap-1 font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-4 lg:flex">
              <IconBranch size={10} />
              <span className="truncate max-w-[120px]">{branch}</span>
            </span>
          )}
        </div>
      )}

      <div className="flex shrink-0 items-center gap-1.5 ml-auto" data-slot="chat-header-actions">
        {!isEmptyDraft && hasChat && (
          <PinnedSummary
            added={repoStatus?.added ?? 0}
            completed={((activeSessionId && subagents[activeSessionId]) || (sessionId && subagents[sessionId]) || []).filter(agent => agent.status === 'completed').length}
            removed={repoStatus?.removed ?? 0}
            running={((activeSessionId && subagents[activeSessionId]) || (sessionId && subagents[sessionId]) || []).filter(agent => agent.status === 'running' || agent.status === 'queued').length}
            sessionKey={activeStoredSession?.id || sessionId || 'draft'}
            title={resolveProjectDisplayName(cwd, title)}
          />
        )}

        {!isEmptyDraft && (
          <SessionActionsMenu
            align="end"
            onDelete={selectedSessionId ? onDeleteSelectedSession : undefined}
            onPin={selectedSessionId ? onToggleSelectedPin : undefined}
            pinned={selectedIsPinned}
            profile={activeStoredSession?.profile}
            sessionId={selectedSessionId || activeSessionId || ''}
            sideOffset={8}
            title={title}
          >
            <button
              aria-label="Session actions"
              className="flex size-7 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink"
              data-slot="chat-actions-trigger"
              type="button"
            >
              <IconMore size={13} />
            </button>
          </SessionActionsMenu>
        )}

        {/* Corner Actions when workspace panel is closed (matching OpenAI Codex Desktop; panel toolbar provides corner controls when open) */}
        {!fileBrowserOpen && (
          <>
            {/* New Tab / New Chat button (always '+' at corner: opens tools in blank draft, new session in chat) */}
            <Tip
              label={isEmptyDraft ? `${t.zones.newTab} · ⌘J` : 'New chat · ⌘N'}
              side="bottom"
            >
              <button
                aria-label={isEmptyDraft ? `${t.zones.newTab} · Open workspace launchpad` : 'New chat'}
                className="pointer-events-auto flex size-7 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink"
                data-aro-new-tab-menu=""
                onClick={() => {
                  if (isEmptyDraft) {
                    openWorkspaceTab('launchpad')
                    toggleRightSide()
                  } else {
                    navigate(NEW_CHAT_ROUTE)
                  }
                }}
                type="button"
              >
                <IconPlus size={13} />
              </button>
            </Tip>

            {/* Workspace Panel Toggle Button matching OpenAI Codex Desktop */}
            <Tip
              label="Open workspace panel · ⌘J"
              side="bottom"
            >
              <button
                aria-label="Open workspace panel · Toggle workspace panel"
                aria-pressed={false}
                className="pointer-events-auto flex size-7 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink"
                onClick={() => {
                  toggleRightSide()
                }}
                type="button"
              >
                <IconPanelRight size={14} />
              </button>
            </Tip>
          </>
        )}
      </div>
    </header>
  )
}
