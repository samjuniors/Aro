/**
 * ARO SIDEBAR — Desktop Left Navigation & Session Roster (Prototype Parity)
 *
 * Implements 100% visual parity with the OLYQA Workbench prototype
 * (prototype/src/workbench/components/Sidebar.tsx), fully wired to the
 * Hermes Electron engine:
 *
 *  · Header: Brand logo + OLYQA wordmark + Collapse button (toggleLeftSide)
 *  · Primary Actions: New Session (⌘N) + Live Session Search
 *  · Main Navigation: Sessions | Projects | Skills | Connectors
 *  · Projects & Session Hierarchy:
 *      - Foldable projects with accent colors & item counts
 *      - Pinned sessions group
 *      - Project-assigned and unassigned sessions
 *      - Live execution status dots (breathing cyan for running, rose for error)
 *      - Context menus: Rename, Pin, Duplicate, Move to Project, Archive, Delete
 *  · Archive Mode: Toggle to view, restore, or purge archived sessions
 *  · Footer: Active Bot profile identity control + Settings link (⌘,)
 *  · Segregation & Audit:
 *      - Extra Hermes surfaces (Cron jobs, Messaging gateway channels,
 *        Remote connection switches, PR filters) are segregated into a
 *        frozen collapsible audit drawer so the prototype UI remains clean.
 */

import './sidebar.css'

import { useStore } from '@nanostores/react'
import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { deleteSession, renameSession } from '@/api/sessions'
import { PrTag } from '@/app/chat/pr-tag'
import { WorktreeDialog } from '@/app/chat/sidebar/projects/worktree-dialog'
import { useSessionPullRequests } from '@/app/chat/sidebar/use-session-pull-requests'
import { openSession } from '@/app/open-session'
import { CAPABILITIES_ROUTE, CRON_ROUTE, navigateToWorkspacePage, NEW_CHAT_ROUTE, SETTINGS_ROUTE } from '@/app/routes'
import { prepareDefaultNewSession } from '@/app/session/new-session-route'
import { type TaskTone, taskTone } from '@/aro/agent-status'
import {
  $autopilotCreating,
  $autopilotDraft,
  isLeadSession,
  leaveAutopilotDraft,
  openAutopilot
} from '@/aro/autopilot/autopilot'
import { FeatureTip } from '@/aro/FeatureTip'
import { TaskStatusDot } from '@/aro/status-indicators'
import { setWorkspaceScope } from '@/components/pane-shell/workspace-scope'
import { Codicon } from '@/components/ui/codicon'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { NotePencil } from '@/lib/icons'
import { formatCombo } from '@/lib/keybinds/combo'
import { useKeybindHint } from '@/lib/keybinds/use-keybind-hint'
import { displayModelName } from '@/lib/model-status-label'
import { cn } from '@/lib/utils'
import { $connectionsRegistry } from '@/store/connection-registry-state'
import { $cronJobs } from '@/store/cron'
import {
  $pinnedSessionIds,
  $sidebarFiltersActive,
  $sidebarMessagingOpenIds,
  pinSession,
  setFileBrowserOpen,
  toggleLeftSide,
  unpinSession
} from '@/store/layout'
import { $dismissedAutoProjectIds, filterVisibleProjects } from '@/store/layout'
import { notify } from '@/store/notifications'
import { $desktopOnboarding, startManualOnboarding } from '@/store/onboarding'
import { $activeGatewayProfile, $profiles, profileLabel, requestFreshSession, selectProfile } from '@/store/profile'
import { exitProjectScope } from '@/store/project-scope'
import {
  $activeProjectId,
  $projectOwnerBySessionId,
  $projects,
  $projectTree,
  deleteProject,
  enterProject,
  openProjectCreate,
  projectRootCwd,
  refreshProjects,
  refreshProjectTree,
  renameProject,
  setActiveProject,
  updateProject
} from '@/store/projects'
import { $pullRequestsByBranch, pullRequestBucket, sessionPrKey } from '@/store/pull-requests'
import {
  $activeSessionId,
  $connection,
  $currentModel,
  $currentProvider,
  $gatewayState,
  $selectedStoredSessionId,
  $sessions,
  $sessionsLoading,
  sessionPinId,
  setActiveSessionId,
  setCurrentCwd,
  setMessages,
  setNewChatWorkspaceTarget,
  setSelectedStoredSessionId,
  setSessions
} from '@/store/session'
import { $sessionDotStateById, showsRunningArc } from '@/store/session-dot-state'
import { $attentionSessionIds, $botChatScopes } from '@/store/session-states'
import { $archivedSessions, loadArchivedSessions } from '@/store/sidebar-archive'
import { useTheme } from '@/themes'
import type { SessionInfo } from '@/types/hermes'

import { AroProjectDialog } from './AroProjectDialog'
import { CodexProfileMenu } from './CodexProfileMenu'
import {
  IconArchive,
  IconCheck,
  IconChevronDown,
  IconCloud,
  IconCopy,
  IconFolder,
  IconMoon,
  IconMore,
  IconPanelLeft,
  IconPencil,
  IconPin,
  IconPlug,
  IconPlus,
  IconPuzzle,
  IconSearch,
  IconSettings,
  IconSliders,
  IconSun,
  IconTrash,
  IconUnpin,
  IconX
} from './Icons'
import { $aroProductMode } from './mode'
import {
  $aroDraftProjectId,
  $aroSessionProjectMap,
  assignSessionToProject,
  removeProjectFromMap,
  resolveAroSessionProjectId,
  setAroDraftProject,
  unassignSessionFromProject
} from './project-session-map'
import { publishSidebarWidth } from './sidebar-width'
import { Button, IconButton, Input, Kbd, Menu, MenuItem, MenuLabel, MenuSep, Modal, Tip } from './ui'
import { WorkspaceModeMenu } from './WorkspaceModeMenu'

export type ViewId = 'projects' | 'skills' | 'connectors' | 'settings'

/** Tasks listed before "Show more": enough to resume recent work without crowding the sidebar. */
const TASKS_SHOWN = 5

export const NAV_ITEMS = [
  { id: 'projects' as ViewId, label: 'Projects', icon: IconFolder, key: '1' },
  { id: 'skills' as ViewId, label: 'Skills', icon: IconPuzzle, key: '2' },
  { id: 'connectors' as ViewId, label: 'Connectors', icon: IconPlug, key: '3' }
]

export const PROJECT_COLORS = [
  { value: '#818cf8', label: 'Iris' },
  { value: '#38bdf8', label: 'Sky' },
  { value: '#34d399', label: 'Mint' },
  { value: '#fbbf24', label: 'Amber' },
  { value: '#f472b6', label: 'Rose' },
  { value: '#a78bfa', label: 'Purple' },
  { value: '#fb923c', label: 'Orange' },
  { value: '#94a3b8', label: 'Slate' }
]

function getAvatarColor(name: string): string {
  const colors = ['#7c6bff', '#10b981', '#35d6c4', '#f97316', '#ec4899', '#3b82f6', '#8b5cf6']
  let hash = 0

  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }

  return colors[Math.abs(hash) % colors.length]
}

/** "5m", "3h", "2d": a sidebar-sized age for a unix-seconds timestamp. */
function shortAge(seconds: number): string {
  if (!seconds) {
    return ''
  }

  const mins = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60))

  return mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)}d`
}

function getInitials(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9]/g, ' ').trim()
  const parts = clean.split(/\s+/).filter(Boolean)

  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }

  return (clean.slice(0, 2) || 'AR').toUpperCase()
}

export interface AroSidebarProps {
  currentView?: string
  onNewSessionInWorkspace?: (path: string | null) => void
  onDeleteSession?: (sessionId: string) => void
  onArchiveSession?: (sessionId: string) => void
}

export function AroSidebar({ onNewSessionInWorkspace, onDeleteSession, onArchiveSession }: AroSidebarProps) {
  const navigate = useNavigate()
  const { t } = useI18n()
  const newTaskHint = useKeybindHint('session.new')
  const searchHint = useKeybindHint('session.focusSearch')
  const { resolvedMode, setMode, themeName } = useTheme()

  // Real Hermes stores
  const sessions = useStore($sessions)
  const sessionsLoading = useStore($sessionsLoading)
  // The first load only: refreshing an empty list reports loading again.
  const [sessionsListed, setSessionsListed] = useState(false)

  if (!sessionsLoading && !sessionsListed) {
    setSessionsListed(true)
  }

  const selectedSessionId = useStore($selectedStoredSessionId)
  const activeSessionId = useStore($activeSessionId)
  const pinnedIds = useStore($pinnedSessionIds)
  const projects = useStore($projects)
  const projectTree = useStore($projectTree)
  const dismissedAutoProjectIds = useStore($dismissedAutoProjectIds)
  const projectOwners = useStore($projectOwnerBySessionId)
  const dotStates = useStore($sessionDotStateById)
  const archivedSessions = useStore($archivedSessions)
  const profiles = useStore($profiles)
  const activeGatewayProfile = useStore($activeGatewayProfile)
  const botChatScopes = useStore($botChatScopes)

  // Frozen / Audit surfaces stores
  const cronJobs = useStore($cronJobs)
  const connectionsRegistry = useStore($connectionsRegistry)
  const remote = useStore($connection)?.mode === 'remote'
  const pullRequests = useStore($pullRequestsByBranch)
  const gatewayReady = useStore($gatewayState) === 'open'
  const messagingOpenIds = useStore($sidebarMessagingOpenIds)
  const filtersActive = useStore($sidebarFiltersActive)

  useSessionPullRequests(sessions, { ready: gatewayReady, wanted: true })

  // Workspace Mode (Sessions = Code | Bots = Agents)
  const productMode = useStore($aroProductMode)

  // Route-derived active state for the nav rows that navigate:
  // the "current" row is whichever destination the router is
  // actually on, so the highlight can never disagree with the location the
  // way the old pure-toggle state did. `activeNav` stays for the Projects
  // row — its destination is the in-sidebar projects tree, not a route.
  const location = useLocation()

  const capabilitiesTab = (() => {
    if (location.pathname !== CAPABILITIES_ROUTE) {
      return null
    }

    return new URLSearchParams(location.search).get('tab') ?? 'skills'
  })()

  const onSettings = location.pathname === SETTINGS_ROUTE

  const autopilotDraft = useStore($autopilotDraft)
  const currentModel = useStore($currentModel)
  const currentProvider = useStore($currentProvider)
  // Before sign-in the config's default model is not one OLYQA can run.
  const modelReady = useStore($desktopOnboarding).configured !== false
  const [machineUser, setMachineUser] = useState('')

  useEffect(() => {
    void window.hermesDesktop
      ?.getMachineProfile?.()
      .then(profile => setMachineUser(profile?.username ?? ''))
      .catch(() => undefined)
  }, [])

  const [activeNav, setActiveNav] = useState<ViewId | null>(null)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [archiveMode, setArchiveMode] = useState(false)

  const [folds, setFolds] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('aro.sidebar.folds') || '{}')
    } catch {
      return {}
    }
  })

  // Frozen surfaces drawer toggle
  const [auditDrawerOpen, setAuditDrawerOpen] = useState(false)

  // Project colors overrides map (locally preserved)
  const [projectColors, setProjectColors] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('aro.project.colors') || '{}')
    } catch {
      return {}
    }
  })

  // Pinned projects list (locally preserved)
  const [pinnedProjectIds, setPinnedProjectIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('aro.sidebar.pinnedProjects') || '[]')
    } catch {
      return []
    }
  })

  const togglePinProject = useCallback((projectId: string) => {
    setPinnedProjectIds(prev => {
      const next = prev.includes(projectId) ? prev.filter(id => id !== projectId) : [...prev, projectId]

      try {
        localStorage.setItem('aro.sidebar.pinnedProjects', JSON.stringify(next))
      } catch {
        // ignore
      }

      return next
    })
  }, [])

  // Modals state
  const [renamingSession, setRenamingSession] = useState<SessionInfo | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  const [deletingSession, setDeletingSession] = useState<SessionInfo | null>(null)

  const [renamingProject, setRenamingProject] = useState<{ id: string; name: string } | null>(null)
  const [newProjectName, setNewProjectName] = useState('')
  const [deletingProject, setDeletingProject] = useState<{ id: string; name: string } | null>(null)

  // Keyboard navigation cursor & focus
  const [cursorId, setCursorId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [menuOpenSessionId, setMenuOpenSessionId] = useState<string | null>(null)

  // Drag and Drop
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropProjectId, setDropProjectId] = useState<string | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem('aro.sidebar.folds', JSON.stringify(folds))
    } catch {
      // ignore
    }
  }, [folds])

  // Refresh archive when entering archive mode
  useEffect(() => {
    if (archiveMode) {
      void loadArchivedSessions()
    }
  }, [archiveMode])

  // Active Bot Identity Calculation
  const activeSession = sessions.find(s => s.id === selectedSessionId)
  const botScope = selectedSessionId ? botChatScopes[selectedSessionId] : undefined
  const currentProfileName = activeSession?.profile || activeGatewayProfile || 'default'
  const matchedProfile = profiles.find(p => p.name === currentProfileName)

  const profileDisplayName = matchedProfile
    ? profileLabel(matchedProfile)
    : currentProfileName !== 'default'
      ? currentProfileName
      : ''

  const botName =
    botScope?.workspaceTabTitle ||
    profileDisplayName ||
    (activeSession?.model ? activeSession.model.split('/').pop() : 'OLYQA Bot')

  const botInitials = getInitials(profileDisplayName || botName || 'OLYQA')
  const botAvatarColor = getAvatarColor(profileDisplayName || botName || 'default')

  // Filtered session list
  const currentList = archiveMode ? archivedSessions : sessions

  const visibleSessions = useMemo(() => {
    const q = search.trim().toLowerCase()

    return currentList.filter(s => {
      const title = (s.title || sessionTitle(s) || '').toLowerCase()

      return !q || title.includes(q)
    })
  }, [currentList, search])

  // Pinned vs Unassigned vs Project-grouped
  const pinnedSessions = useMemo(() => {
    if (archiveMode) {
      return []
    }

    return visibleSessions.filter(s => pinnedIds.includes(sessionPinId(s)))
  }, [visibleSessions, pinnedIds, archiveMode])

  const gatewayState = useStore($gatewayState)

  // Refresh projects and authoritative tree on load & whenever gateway connects or profile changes
  useEffect(() => {
    void refreshProjects()
    void refreshProjectTree()
  }, [gatewayReady, activeGatewayProfile])

  // Explicit user-created projects ($projects), enriched with tree repository metadata
  const effectiveProjects = useMemo(() => {
    const list: Array<{
      id: string
      name: string
      color?: string | null
      path?: string | null
      folders?: Array<{ path: string }>
      archived?: boolean
    }> = []

    const seen = new Set<string>()

    // Explicit projects from $projects
    for (const p of projects) {
      if (p.id && !p.archived && !seen.has(p.id)) {
        seen.add(p.id)
        const pPath = p.primary_path || p.folders?.[0]?.path

        const pName =
          p.name ||
          (pPath
            ? pPath
                .replace(/[/\\]+$/, '')
                .split(/[/\\]/)
                .pop()
            : '') ||
          p.id

        const treeNode = projectTree.find(n => n.id === p.id)
        const mergedFolders: Array<{ path: string }> = [...(p.folders || [])]

        if (treeNode?.repos) {
          for (const r of treeNode.repos) {
            if (r.path && !mergedFolders.some(f => f.path === r.path)) {
              mergedFolders.push({ path: r.path })
            }
          }
        }

        list.push({
          id: p.id,
          name: pName,
          color: p.color,
          path: pPath,
          folders: mergedFolders,
          archived: p.archived
        })
      }
    }

    return list
  }, [projects, projectTree])

  const discoveredRepositories = useMemo(
    () => filterVisibleProjects(projectTree, dismissedAutoProjectIds).filter(project => project.isAuto && project.path),
    [projectTree, dismissedAutoProjectIds]
  )

  const aroSessionProjectMap = useStore($aroSessionProjectMap)

  const pinnedProjectsList = useMemo(() => {
    if (archiveMode) {
      return []
    }

    return effectiveProjects.filter(p => pinnedProjectIds.includes(p.id))
  }, [effectiveProjects, pinnedProjectIds, archiveMode])

  const isPinnedFolded = Boolean(folds['__section_pinned__'])
  // A search always shows its matches, folded or not.
  const isTasksFolded = Boolean(folds['__section_tasks__']) && !search.trim()

  // Projects stay folded to their one-line header until the user opens them.
  // The codex shell hides the Projects heading, so its fold can't hide the groups there.
  const isProjectsFolded =
    document.documentElement.dataset.aroShell === 'codex' ? false : (folds['__section_projects__'] ?? false)

  const [showAllTasks, setShowAllTasks] = useState(false)
  const autopilotOn = cronJobs.filter(job => job.enabled).length
  const totalPinnedCount = pinnedSessions.length + pinnedProjectsList.length

  // Grouped sessions by project using OLYQA + Hermes authoritative ownership
  const projectSessionsMap = useMemo(() => {
    const map: Record<string, SessionInfo[]> = {}

    for (const p of effectiveProjects) {
      map[p.id] = []
    }

    for (const s of visibleSessions) {
      if (!pinnedIds.includes(sessionPinId(s))) {
        const pId = resolveAroSessionProjectId(s, effectiveProjects, projectOwners, aroSessionProjectMap)

        if (pId && map[pId]) {
          map[pId].push(s)
        }
      }
    }

    return map
  }, [visibleSessions, effectiveProjects, pinnedIds, projectOwners, aroSessionProjectMap])

  const unassignedSessions = useMemo(() => {
    return visibleSessions.filter(s => {
      if (pinnedIds.includes(sessionPinId(s)) && !archiveMode) {
        return false
      }

      const pId = resolveAroSessionProjectId(s, effectiveProjects, projectOwners, aroSessionProjectMap)

      return !pId
    })
  }, [visibleSessions, pinnedIds, archiveMode, effectiveProjects, projectOwners, aroSessionProjectMap])

  const attentionIds = useStore($attentionSessionIds)

  const needsYouSessions = useMemo(() => {
    const ids = new Set(attentionIds)

    return archiveMode || !ids.size ? [] : sessions.filter(s => ids.has(s.id))
  }, [attentionIds, sessions, archiveMode])

  // One flat task list: running first, then finished-but-unread, then most recent.
  const taskSessions = useMemo(() => {
    const waiting = new Set(attentionIds)

    const rank = (id: string) =>
      dotStates[id] === 'working' || dotStates[id] === 'stalled' ? 0 : dotStates[id] === 'unread' ? 1 : 2

    const recent = (x: SessionInfo) => Math.max(x.last_active || 0, x.started_at || 0)

    const unassigned = new Set(unassignedSessions.map(x => x.id))

    return visibleSessions
      .filter(x => unassigned.has(x.id) && !waiting.has(x.id) && !pinnedIds.includes(sessionPinId(x)))
      .sort((a, b) => rank(a.id) - rank(b.id) || recent(b) - recent(a))
  }, [visibleSessions, unassignedSessions, attentionIds, dotStates, pinnedIds])

  // Project groups, most recently used first (Claude's sidebar).
  const projectGroups = useMemo(() => {
    const recent = (id: string) =>
      Math.max(0, ...(projectSessionsMap[id] || []).map(x => Math.max(x.last_active || 0, x.started_at || 0)))

    return effectiveProjects.filter(p => !pinnedProjectIds.includes(p.id)).sort((a, b) => recent(b.id) - recent(a.id))
  }, [effectiveProjects, projectSessionsMap, pinnedProjectIds])

  // Bot conversations (Bots / Agents mode)
  const botSessions = useMemo(() => {
    const q = search.trim().toLowerCase()

    return currentList.filter(s => {
      const isBotSession =
        Boolean(s.profile && s.profile !== 'default') ||
        Boolean(botChatScopes[s.id]) ||
        (currentProfileName !== 'default' && s.profile === currentProfileName)

      const matches = isBotSession || profiles.length <= 1

      if (!matches) {
        return false
      }

      const title = (s.title || sessionTitle(s) || '').toLowerCase()

      return !q || title.includes(q)
    })
  }, [currentList, search, botChatScopes, currentProfileName, profiles.length])

  // Draft identity belongs to the session controller; sidebar rows are created
  // after the first send. Inventing a draft id here suppresses the intro and
  // bypasses the controller's composer reset.
  const handleNewSession = useCallback(
    (projectId?: string) => {
      leaveAutopilotDraft()
      setWorkspaceScope('sessions')
      setFileBrowserOpen(false)
      setAroDraftProject(projectId ?? null)

      if (projectId) {
        const node = projectTree.find(project => project.id === projectId)
        const project = effectiveProjects.find(project => project.id === projectId)
        const cwd = projectRootCwd(node) || project?.path || project?.folders?.[0]?.path || null
        enterProject(projectId)
        onNewSessionInWorkspace?.(cwd)
      } else {
        setNewChatWorkspaceTarget(null)
        $activeProjectId.set(null)
        exitProjectScope()
        setCurrentCwd('')
        // Same as the classic New session row: a saved default profile picks the owner.
        prepareDefaultNewSession()
        requestFreshSession()
      }

      navigate(NEW_CHAT_ROUTE)
    },
    [onNewSessionInWorkspace, navigate, projectTree, effectiveProjects]
  )

  // Handle Move Session to Project
  const handleMoveSessionToProject = useCallback(
    async (sessionId: string, targetProjectId: string) => {
      try {
        await assignSessionToProject(sessionId, targetProjectId)
        const proj = effectiveProjects.find(p => p.id === targetProjectId)
        notify({ kind: 'info', message: proj ? `Session moved to '${proj.name}'` : 'Session moved to project' })
      } catch (err) {
        console.error('Failed to move session to project:', err)
      }
    },
    [effectiveProjects]
  )

  // Handle Select Session
  const handleSelectSession = useCallback(
    (sessionId: string) => {
      setAroDraftProject(null)
      setCursorId(sessionId)

      if (sessionId.startsWith('draft_')) {
        setSelectedStoredSessionId(sessionId)
        setActiveSessionId(sessionId)
        setMessages([])
        navigate(NEW_CHAT_ROUTE)

        return
      }

      openSession(sessionId, navigate)
    },
    [navigate]
  )

  // Active keyboard navigation across visible sessions
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null

      const isInput =
        Boolean(target) &&
        (['INPUT', 'TEXTAREA'].includes(target!.tagName) || Boolean(target!.isContentEditable))

      const isSearchInput = e.target === searchInputRef.current

      // Cmd+F or Ctrl+F (without Shift/Alt, outside editable fields): Open search and focus input
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && !isInput && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setSearchOpen(true)

        if (typeof requestAnimationFrame !== 'undefined') {
          requestAnimationFrame(() => searchInputRef.current?.focus())
        } else {
          searchInputRef.current?.focus()
        }

        return
      }

      // Escape in search input: clear search or close
      if (e.key === 'Escape' && isSearchInput) {
        e.preventDefault()

        if (search) {
          setSearch('')
        } else {
          setSearchOpen(false)
          searchInputRef.current?.blur()
        }

        return
      }

      // If user is typing in another input (e.g. rename modal), don't navigate
      if (isInput && !isSearchInput) {
        return
      }

      // Down arrow in search jumps to list
      if (isSearchInput && e.key === 'ArrowDown' && visibleSessions.length > 0) {
        e.preventDefault()
        searchInputRef.current?.blur()
        setCursorId(visibleSessions[0]?.id ?? null)

        return
      }

      // A focused button, menu or dialog keeps its own arrows and Enter; only unfocused keys and the list's are ours.
      const focused = target instanceof HTMLElement && target !== document.body
      const inRow = focused && Boolean(target.closest('[data-session]'))

      if (e.defaultPrevented || (focused && !inRow && !isSearchInput)) {
        return
      }

      // Arrow navigation across sessions
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!visibleSessions.length) {
          return
        }

        e.preventDefault()

        const currentIndex = visibleSessions.findIndex(s => s.id === (cursorId || selectedSessionId))
        let nextIndex: number

        if (e.key === 'ArrowDown') {
          nextIndex = currentIndex === -1 || currentIndex >= visibleSessions.length - 1 ? 0 : currentIndex + 1
        } else {
          nextIndex = currentIndex <= 0 ? visibleSessions.length - 1 : currentIndex - 1
        }

        const nextSession = visibleSessions[nextIndex]

        if (nextSession) {
          setCursorId(nextSession.id)
          const el = listRef.current?.querySelector(`[data-session="${nextSession.id}"]`)

          if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
          }
        }

        return
      }

      // Enter key opens the cursor-selected session
      if (e.key === 'Enter' && cursorId && !isInput) {
        e.preventDefault()
        handleSelectSession(cursorId)

        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cursorId, selectedSessionId, visibleSessions, search, handleSelectSession])

  // Handle Pin Toggle
  const handleTogglePin = useCallback(
    (sessionId: string) => {
      const session = sessions.find(item => item.id === sessionId)
      const pinId = session ? sessionPinId(session) : sessionId

      if (pinnedIds.includes(pinId)) {
        unpinSession(pinId)
      } else {
        pinSession(pinId)
      }
    },
    [pinnedIds, sessions]
  )

  // Handle Rename Submit
  const handleSaveRename = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()

      if (!renamingSession || !renameTitle.trim()) {
        return
      }

      if (renamingSession.id.startsWith('draft_')) {
        setSessions(prev => prev.map(s => (s.id === renamingSession.id ? { ...s, title: renameTitle.trim() } : s)))
        setRenamingSession(null)

        return
      }

      try {
        await renameSession(renamingSession.id, renameTitle.trim())
      } catch {
        // handled
      }

      setRenamingSession(null)
    },
    [renamingSession, renameTitle]
  )

  // Handle Delete Confirm
  const handleConfirmDelete = useCallback(async () => {
    if (!deletingSession) {
      return
    }

    const id = deletingSession.id

    if (id.startsWith('draft_')) {
      setSessions(prev => prev.filter(s => s.id !== id))
      unassignSessionFromProject(id)

      if (selectedSessionId === id) {
        setActiveSessionId(null)
        setSelectedStoredSessionId(null)
      }

      setDeletingSession(null)

      return
    }

    if (onDeleteSession) {
      onDeleteSession(id)
    } else {
      try {
        await deleteSession(id)
      } catch {
        // ignore
      }
    }

    setDeletingSession(null)
  }, [deletingSession, onDeleteSession, selectedSessionId])

  // Handle Archive Session
  const handleArchive = useCallback(
    (sessionId: string) => {
      if (onArchiveSession) {
        onArchiveSession(sessionId)
      }
    },
    [onArchiveSession]
  )

  // Render a Single Session Row (Prototype Parity)
  const renderSessionRow = (session: SessionInfo) => {
    const isSelected = selectedSessionId === session.id || activeSessionId === session.id
    const isPinned = pinnedIds.includes(sessionPinId(session))
    const dot = dotStates[session.id]
    const isRunning = dot ? showsRunningArc(dot) : false
    const title = sessionTitle(session) || 'Untitled Session'
    const prKey = sessionPrKey(session)
    const pr = prKey ? pullRequests[prKey] : undefined

    // A blocking prompt is claimed by attention before the dot map catches up.
    const tone = taskTone({
      dot: attentionIds.includes(session.id) ? 'needs-input' : dot,
      failed: Boolean(session.ended_at && session.ended_at < 0),
      pr: pullRequestBucket(pr)
    })

    // A word for live, waiting and failed tasks; a short age for the rest.
    const metaTone: TaskTone = tone === 'quiet' ? 'running' : tone.startsWith('pr-') ? 'idle' : tone

    const metaWords: Partial<Record<TaskTone, string>> = {
      background: t.aroSidebar.taskBackground,
      failed: t.aroSidebar.taskFailed,
      needs: t.aroSidebar.taskWaiting,
      running: t.aroSidebar.taskRunning,
      review: t.aroSidebar.taskReview
    }

    const meta = metaWords[metaTone] ?? shortAge(Math.max(session.last_active || 0, session.started_at || 0))

    return (
      <div
        className={cn(
          'session-list-row group',
          isSelected && 'selected',
          cursorId === session.id && 'keyboard-selected',
          dragId === session.id && 'opacity-40'
        )}
        data-session={session.id}
        draggable
        key={session.id}
        onContextMenu={e => {
          e.preventDefault()
          setMenuOpenSessionId(prev => (prev === session.id ? null : session.id))
        }}
        onDragEnd={() => {
          setDragId(null)
          setDropProjectId(null)
        }}
        onDragStart={e => {
          setDragId(session.id)
          e.dataTransfer.setData('text/plain', session.id)
          e.dataTransfer.effectAllowed = 'move'
        }}
      >
        <TaskStatusDot className="aro-task-dot" label={t.aroSidebar.taskTone[tone]} tone={tone} />
        <button
          aria-label={title}
          className="min-w-0 flex-1 truncate text-left text-aro-sm text-aro-ink-2"
          onClick={() => handleSelectSession(session.id)}
          type="button"
        >
          {title}
        </button>

        {/* Live state: a word for live tasks, a short age for the rest */}
        {isRunning && (
          <span aria-label={t.aroSidebar.runningTurn} className="aro-session-running" role="status">
            <Codicon className="aro-summary-spin" name="loading" />
          </span>
        )}
        {meta ? (
          <span className="aro-task-meta" data-tone={metaTone}>
            {meta}
          </span>
        ) : null}
        {pr && <PrTag className="aro-task-pr" pr={pr} />}
        {!archiveMode && (
          <div className="aro-session-quick-actions" data-pinned={isPinned}>
            <Tip label={isPinned ? 'Unpin chat' : 'Pin chat'}>
              <button
                aria-label={`${isPinned ? 'Unpin' : 'Pin'} chat: ${title}`}
                aria-pressed={isPinned}
                onClick={() => handleTogglePin(session.id)}
                type="button"
              >
                {isPinned ? <IconUnpin size={15} /> : <IconPin size={15} />}
              </button>
            </Tip>
            {onArchiveSession && (
              <Tip label={t.aroSidebar.archiveChat}>
                <button
                  aria-label={t.aroSidebar.archiveChatNamed(title)}
                  onClick={() => handleArchive(session.id)}
                  type="button"
                >
                  <IconArchive size={15} />
                </button>
              </Tip>
            )}
          </div>
        )}
        {isPinned && !archiveMode && (
          <IconPin className="aro-session-pinned-marker shrink-0 text-aro-ink-4" size={12} />
        )}

        {/* Context Menu Button */}
        <Menu
          align="right"
          onOpenChange={open => {
            setMenuOpenSessionId(open ? session.id : null)
          }}
          open={menuOpenSessionId === session.id}
          trigger={open => (
            <button
              aria-label={`Actions for ${title}`}
              className={cn(
                'session-row-more',
                (open || menuOpenSessionId === session.id) && 'opacity-100 bg-aro-hover text-aro-ink'
              )}
              type="button"
            >
              <IconMore size={13} />
            </button>
          )}
          width={210}
        >
          {close => (
            <>
              <MenuItem
                icon={<IconPencil size={12} />}
                label={t.aroSidebar.rename}
                onClick={() => {
                  setRenamingSession(session)
                  setRenameTitle(title)
                  setMenuOpenSessionId(null)
                  close()
                }}
              />
              <MenuItem
                icon={<IconPin size={12} />}
                label={isPinned ? 'Unpin' : 'Pin'}
                onClick={() => {
                  handleTogglePin(session.id)
                  setMenuOpenSessionId(null)
                  close()
                }}
              />
              <MenuItem
                icon={<IconCopy size={12} />}
                label={t.aroSidebar.copyTitle}
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(title)
                    notify({ kind: 'info', message: 'Session title copied to clipboard' })
                  }

                  setMenuOpenSessionId(null)
                  close()
                }}
              />
              <MenuItem
                icon={<IconCopy size={12} />}
                label={t.aroSidebar.duplicate}
                onClick={() => {
                  handleNewSession()
                  setMenuOpenSessionId(null)
                  close()
                }}
              />
              {effectiveProjects.length > 0 && (
                <>
                  <MenuSep />
                  <MenuLabel>{t.aroSidebar.moveToProject}</MenuLabel>
                  {effectiveProjects.map(p => {
                    const currentPid = resolveAroSessionProjectId(
                      session,
                      effectiveProjects,
                      projectOwners,
                      aroSessionProjectMap
                    )

                    const isCurrent = currentPid === p.id

                    return (
                      <MenuItem
                        active={isCurrent}
                        icon={<IconFolder size={12} style={{ color: p.color || '#818cf8' }} />}
                        key={p.id}
                        label={p.name}
                        onClick={async () => {
                          if (!isCurrent) {
                            await handleMoveSessionToProject(session.id, p.id)
                          }

                          close()
                        }}
                      />
                    )
                  })}
                  {resolveAroSessionProjectId(session, effectiveProjects, projectOwners, aroSessionProjectMap) && (
                    <MenuItem
                      icon={<IconX size={12} />}
                      label={t.aroSidebar.removeFromProject}
                      onClick={() => {
                        unassignSessionFromProject(session.id)
                        notify({ kind: 'info', message: 'Session moved to Unassigned' })
                        close()
                      }}
                    />
                  )}
                </>
              )}
              <MenuSep />
              <MenuItem
                icon={<IconArchive size={12} />}
                label={archiveMode ? 'Restore session' : 'Archive session'}
                onClick={() => {
                  handleArchive(session.id)
                  close()
                }}
              />
              <MenuItem
                danger
                icon={<IconTrash size={12} />}
                label={t.aroSidebar.deleteSession}
                onClick={() => {
                  setDeletingSession(session)
                  close()
                }}
              />
            </>
          )}
        </Menu>
      </div>
    )
  }

  // Render a Single Project Group
  const renderProjectGroup = (project: (typeof effectiveProjects)[0]) => {
    const items = projectSessionsMap[project.id] || []
    const color = projectColors[project.id] || project.color || '#818cf8'
    // Like Claude: a project with tasks starts open, an empty one folded.
    const isFolded = folds[project.id] ?? !items.length
    const isPinned = pinnedProjectIds.includes(project.id)

    return (
      <section
        className={cn('sidebar-project-group overflow-x-hidden', dropProjectId === project.id && 'drop-target')}
        key={project.id}
        onDragLeave={e => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDropProjectId(null)
          }
        }}
        onDragOver={e => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'

          if (dropProjectId !== project.id) {
            setDropProjectId(project.id)
          }
        }}
        onDrop={async e => {
          e.preventDefault()
          const targetProjectId = project.id
          const sessionId = e.dataTransfer.getData('text/plain') || dragId
          setDropProjectId(null)
          setDragId(null)

          if (sessionId && targetProjectId) {
            await handleMoveSessionToProject(sessionId, targetProjectId)
          }
        }}
      >
        <div
          className="aro-project-heading group flex items-center gap-1 py-1 cursor-grab active:cursor-grabbing select-none"
          draggable
          onDragStart={e => {
            e.dataTransfer.setData('application/aro-project', project.id)
            e.dataTransfer.setData('text/plain', project.name)
            e.dataTransfer.effectAllowed = 'copyMove'
          }}
          title={`Drag ${project.name} to composer to attach`}
        >
          <button
            aria-label={`${isFolded ? 'Expand' : 'Collapse'} ${project.name}`}
            className="aro-project-toggle flex min-w-0 flex-1 items-center gap-1.5 rounded-control px-1 py-0.5 text-left transition-colors hover:bg-aro-hover/60"
            onClick={() => setFolds(prev => ({ ...prev, [project.id]: !isFolded }))}
            type="button"
          >
            <IconChevronDown
              className={cn(
                'aro-project-chevron shrink-0 text-aro-ink-4 transition-transform duration-aro-slow',
                isFolded && '-rotate-90'
              )}
              size={12}
            />
            <IconFolder className="aro-project-folder shrink-0" size={14} style={{ color, fill: `${color}25` }} />
            <span className="rail-label truncate text-aro-sm font-medium text-aro-ink-2">{project.name}</span>
            {remote && <IconCloud className="aro-project-cloud shrink-0 text-aro-ink-3" size={14} />}
            {isPinned && <IconPin className="text-aro-amber-soft shrink-0" size={10} />}
            <span className="ml-auto shrink-0 text-aro-xs text-aro-ink-4 opacity-0 transition-opacity group-hover:opacity-100">
              {items.length || ''}
            </span>
          </button>

          <Tip label={`New session in ${project.name}`}>
            <button
              aria-label={`New session in ${project.name}`}
              className="flex size-[20px] items-center justify-center rounded-control text-aro-ink-4 opacity-0 transition-colors hover:bg-aro-hover hover:text-aro-ink group-hover:opacity-100"
              onClick={() => handleNewSession(project.id)}
              type="button"
            >
              <IconPlus size={12} />
            </button>
          </Tip>

          <Menu
            align="right"
            trigger={open => (
              <button
                aria-label={`Project actions for ${project.name}`}
                className={cn('session-row-more', open && 'opacity-100 bg-aro-hover text-aro-ink')}
                type="button"
              >
                <IconMore size={12} />
              </button>
            )}
            width={210}
          >
            {close => (
              <>
                <MenuItem
                  icon={<IconPencil size={12} />}
                  label={t.aroSidebar.renameProject}
                  onClick={() => {
                    setRenamingProject(project)
                    setNewProjectName(project.name)
                    close()
                  }}
                />
                <MenuItem
                  icon={<IconPin size={12} />}
                  label={isPinned ? 'Unpin project' : 'Pin project'}
                  onClick={() => {
                    togglePinProject(project.id)
                    close()
                  }}
                />
                <MenuItem
                  icon={<IconPlus size={12} />}
                  label={t.aroSidebar.newSessionHere}
                  onClick={() => {
                    handleNewSession(project.id)
                    close()
                  }}
                />
                <MenuSep />
                <MenuLabel>{t.aroSidebar.projectColor}</MenuLabel>
                <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5">
                  {PROJECT_COLORS.map(c => (
                    <button
                      aria-label={`Select ${c.label} color`}
                      className={cn(
                        'relative flex size-[18px] cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-110',
                        color === c.value && 'ring-2 ring-aro-ink ring-offset-1'
                      )}
                      key={c.value}
                      onClick={async () => {
                        const updated = { ...projectColors, [project.id]: c.value }
                        setProjectColors(updated)

                        try {
                          localStorage.setItem('aro.project.colors', JSON.stringify(updated))
                          await updateProject(project.id, { color: c.value })
                        } catch {
                          // ignore
                        }

                        close()
                      }}
                      style={{ backgroundColor: c.value }}
                      type="button"
                    >
                      {color === c.value && <IconCheck className="text-white drop-shadow-(--aro-shadow-e1)" size={9} />}
                    </button>
                  ))}
                </div>
                <MenuSep />
                <MenuItem
                  danger
                  icon={<IconTrash size={12} />}
                  label={t.aroSidebar.deleteProject}
                  onClick={() => {
                    setDeletingProject(project)
                    close()
                  }}
                />
              </>
            )}
          </Menu>
        </div>

        {!isFolded && (
          <div className="aro-project-chats pl-3.5">
            {items.map(renderSessionRow)}
            {!items.length && (
              <button
                className="w-full py-1 pl-2 text-left text-aro-sm text-aro-ink-4 hover:text-aro-ink-2"
                onClick={() => handleNewSession(project.id)}
                type="button"
              >
                Start a session
              </button>
            )}
          </div>
        )}
      </section>
    )
  }

  // Audit drawer component helper to preserve Hermes surfaces cleanly
  const renderAuditDrawer = () => (
    <div className="sidebar-audit-section">
      <button className="sidebar-audit-header" onClick={() => setAuditDrawerOpen(!auditDrawerOpen)} type="button">
        <span>{auditDrawerOpen ? 'Fewer workspace tools' : 'More workspace tools'}</span>
        <span className="text-aro-xs text-aro-ink-4">
          {(() => {
            const count = cronJobs.length + messagingOpenIds.length + (connectionsRegistry?.connections?.length || 0)

            return `${count} ${count === 1 ? 'item' : 'items'}`
          })()}
        </span>
      </button>

      {auditDrawerOpen && (
        <div className="sidebar-audit-content">
          <div className="sidebar-audit-item">
            <span>{t.aroSidebar.cronTasks}</span>
            <span className="text-aro-xs">{cronJobs.length} scheduled</span>
          </div>
          <div className="sidebar-audit-item">
            <span>{t.aroSidebar.messagingGateways}</span>
            <span className="text-aro-xs">{messagingOpenIds.length} open</span>
          </div>
          <div className="sidebar-audit-item">
            <span>{t.aroSidebar.remoteConnections}</span>
            <span className="text-aro-xs">
              {connectionsRegistry?.connections?.length || 1} registered
            </span>
          </div>
          <div className="sidebar-audit-item">
            <span>{t.aroUi.prBranchFilters}</span>
            <span className="text-aro-xs">{filtersActive ? 'Active' : 'Idle'}</span>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <aside
      className="codex-sidebar overflow-x-hidden"
      data-search-open={searchOpen || Boolean(search) ? '' : undefined}
      ref={publishSidebarWidth}
    >
      {/* ── Brand Header: Logo + Mode Switcher + Collapse Button ── */}
      <div className="sidebar-brand">
        <WorkspaceModeMenu variant="sidebar" />
        <IconButton
          className="aro-codex-sidebar-search ml-auto"
          icon={IconSearch}
          label={t.aroSidebar.searchSessions}
          onClick={() => {
            setSearchOpen(open => !open)
            requestAnimationFrame(() => searchInputRef.current?.focus())
          }}
          size={26}
        />
        <IconButton
          className="aro-codex-theme-toggle"
          icon={resolvedMode === 'dark' ? IconSun : IconMoon}
          label={resolvedMode === 'dark' ? t.aroSidebar.switchToLight : t.aroSidebar.switchToDark}
          onClick={() => setMode(resolvedMode === 'dark' ? 'light' : 'dark')}
          size={26}
        />
        <IconButton
          className="ml-auto"
          icon={IconPanelLeft}
          label={t.aroSidebar.collapseSidebar}
          onClick={() => toggleLeftSide()}
          size={26}
        />
      </div>

      {productMode === 'code' ? (
        /* ══════════════════════════════════════════════════════════════
           CODE WORKSPACE: Sessions, Projects, Skills, Connectors
           ══════════════════════════════════════════════════════════════ */
        <>
          {/* Primary Action: New Session (⌘N) + Search Bar */}
          <div className="sidebar-primary-actions">
            <button
              className="new-session-action"
              data-home={location.pathname === NEW_CHAT_ROUTE && !selectedSessionId && !autopilotDraft ? '' : undefined}
              onClick={() => handleNewSession()}
              type="button"
            >
              {themeName === 'charcoal' ? <NotePencil size={16} /> : <IconPlus size={16} />}
              <span className="rail-label">
                <span className="aro-default-recents-label">{t.aroSidebar.newSession}</span>
                <span className="aro-codex-recents-label">{t.aroSidebar.newTask}</span>
              </span>
              <span aria-hidden="true" className="rail-kbd ml-auto text-aro-xs text-aro-ink-4">
                {newTaskHint}
              </span>
            </button>
            <button
              aria-expanded={searchOpen || Boolean(search)}
              className="sidebar-navigation-row"
              data-aro-search-row=""
              onClick={() => {
                setSearchOpen(open => !open)
                requestAnimationFrame(() => searchInputRef.current?.focus())
              }}
              type="button"
            >
              <IconSearch size={16} />
              <span className="rail-label">{t.aroComposer.whereSearch}</span>
              {searchHint && <span aria-hidden="true" className="rail-kbd ml-auto">{searchHint}</span>}
            </button>
            <FeatureTip
              // It opens over the chat list, so only while that list is empty.
              hidden={!sessionsListed || sessions.length > 0}
              id="autopilot-projects"
              text={t.aroFeatureTip.autopilotText}
              title={t.aroFeatureTip.autopilotTitle}
            >
              <div className="aro-nav-row-wrap">
                <button
                  aria-current={
                    (autopilotDraft && location.pathname === NEW_CHAT_ROUTE) || isLeadSession(selectedSessionId)
                      ? 'page'
                      : undefined
                  }
                  className="sidebar-navigation-row aro-lead-row"
                  data-aro-lead=""
                  onClick={() => openAutopilot(navigate)}
                  type="button"
                >
                  <svg
                    aria-hidden="true"
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <path d="M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5.6 5.6l2 2M16.4 16.4l2 2" />
                  </svg>
                  <span className="rail-label">{t.aroAutopilot.nav}</span>
                </button>
                <Tip label={t.aroAutopilot.projects.newFromSidebar}>
                  <button
                    aria-label={t.aroAutopilot.projects.newFromSidebar}
                    className="aro-nav-row-add"
                    data-aro-lead-add=""
                    onClick={() => {
                      openAutopilot(navigate)
                      $autopilotCreating.set(true)
                    }}
                    type="button"
                  >
                    <IconPlus size={14} />
                  </button>
                </Tip>
              </div>
            </FeatureTip>
            <button
              aria-current={location.pathname === CRON_ROUTE ? 'page' : undefined}
              className="sidebar-navigation-row aro-autopilot-row"
              data-aro-autopilot=""
              onClick={() => navigate(CRON_ROUTE)}
              type="button"
            >
              <svg
                aria-hidden="true"
                fill="none"
                height="16"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
                width="16"
              >
                <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" />
              </svg>
              <span className="rail-label">{t.aroSidebar.autopilot}</span>
              {autopilotOn > 0 ? (
                <span className="ml-auto text-aro-xs text-aro-ink-4">
                  {t.aroSidebar.autopilotOn(autopilotOn)}
                </span>
              ) : null}
            </button>
            <button
              aria-current={location.pathname === CAPABILITIES_ROUTE ? 'page' : undefined}
              className="sidebar-navigation-row"
              data-aro-plugins=""
              onClick={() => navigate(`${CAPABILITIES_ROUTE}?tab=plugins`)}
              type="button"
            >
              <IconPlug size={16} />
              <span className="rail-label">{t.aroSidebar.plugins}</span>
            </button>

            <div className="sidebar-search-wrap">
              <IconSearch
                className="pointer-events-none absolute top-1/2 left-[10px] -translate-y-1/2 text-aro-ink-4"
                size={13}
              />
              <input
                aria-label={t.aroSidebar.searchSessions}
                className="sidebar-search"
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    e.stopPropagation()

                    if (search) {
                      setSearch('')
                    } else {
                      setSearchOpen(false)
                      searchInputRef.current?.blur()
                    }
                  }
                }}
                placeholder={t.aroSidebar.searchSessions}
                ref={searchInputRef}
                type="text"
                value={search}
              />
              {search && (
                <button
                  aria-label={t.aroSidebar.clearSearch}
                  className="absolute top-1/2 right-[8px] -translate-y-1/2 flex size-[18px] items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors"
                  onClick={() => {
                    setSearch('')
                    searchInputRef.current?.focus()
                  }}
                  type="button"
                >
                  <IconX size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Main Navigation Strip (NAV_ITEMS: Projects, Skills, Connectors).
              Skills/Connectors rows both route to the live
              capabilities page on their own tab (the verified
              surface), with `navigateToWorkspacePage`
              covering the re-click case (already on the target → imperative
              workspace-pane reveal). Their active state is route-derived, so
              aria-current="page" is truthful. Projects keeps the highlight
              toggle: its destination is the projects tree directly below,
              not a routed view. */}
          <nav aria-label={t.aroSidebar.workspaceNavigation} className="sidebar-main-nav">
            {NAV_ITEMS.map(it => {
              const isStubRowClosed = it.id === 'skills' || it.id === 'connectors'

              const isActive = isStubRowClosed ? capabilitiesTab === it.id : activeNav === it.id

              return (
                <button
                  aria-current={isActive ? 'page' : undefined}
                  className={cn('sidebar-navigation-row', isActive && 'active')}
                  key={it.id}
                  onClick={() => {
                    if (it.id === 'skills') {
                      navigateToWorkspacePage(navigate, `${CAPABILITIES_ROUTE}?tab=skills`)
                    } else if (it.id === 'connectors') {
                      navigateToWorkspacePage(navigate, `${CAPABILITIES_ROUTE}?tab=connectors`)
                    } else {
                      setActiveNav(prev => (prev === it.id ? null : it.id))
                      setFolds(prev => ({ ...prev, __section_projects__: false }))
                    }
                  }}
                  type="button"
                >
                  <it.icon size={15} />
                  <span className="rail-label">{it.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Archive Mode Banner (only shown in archiveMode) */}
          {archiveMode && (
            <div className="sidebar-projects-heading">
              <span className="rail-label">{t.aroSidebar.archive}</span>

              <Menu
                align="right"
                trigger={open => (
                  <button
                    aria-label={t.aroSidebar.sessionListOptions}
                    className={cn('ml-auto text-aro-ink-4 hover:text-aro-ink cursor-pointer', open && 'text-aro-ink')}
                    type="button"
                  >
                    <IconMore size={14} />
                  </button>
                )}
                width={175}
              >
                {close => (
                  <MenuItem
                    icon={<IconArchive size={12} />}
                    label={t.aroSidebar.activeSessions}
                    onClick={() => {
                      setArchiveMode(false)
                      close()
                    }}
                  />
                )}
              </Menu>
            </div>
          )}

          {/* Session & Project Hierarchical List */}
          <div className="aro-scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-3" ref={listRef}>
            {archiveMode ? (
              /* Archive View */
              <div>
                {visibleSessions.length > 0 ? (
                  visibleSessions.map(renderSessionRow)
                ) : (
                  <p className="py-6 text-center text-aro-xs text-aro-ink-4">{t.aroSidebar.nothingArchived}</p>
                )}
              </div>
            ) : (
              /* Active Sessions & Projects Hierarchy */
              <>
                {/* ── 0. NEEDS YOU: sessions waiting on an approval or answer, across projects ── */}
                {needsYouSessions.length > 0 && (
                  <div className="mb-2" data-sidebar-needs-you>
                    <div className="sidebar-projects-heading">
                      <span className="rail-label text-aro-amber-soft">{t.aroSidebar.needsYou}</span>
                      <span className="ml-auto text-aro-xs text-aro-ink-4">
                        {needsYouSessions.length}
                      </span>
                    </div>
                    <div className="space-y-0.5">{needsYouSessions.map(renderSessionRow)}</div>
                  </div>
                )}

                {/* ── 1. PINNED SECTION (Collapsible with Down Arrow) ── */}
                {totalPinnedCount > 0 && (
                  <div className="mb-2" data-sidebar-pinned>
                    <button
                      aria-label={`${isPinnedFolded ? 'Expand' : 'Collapse'} Pinned`}
                      className="flex w-full min-w-0 items-center gap-1.5 rounded-control px-2 py-1 text-left transition-colors hover:bg-aro-hover/60 group/section"
                      data-sidebar-section-heading="pinned"
                      onClick={() =>
                        setFolds(prev => ({
                          ...prev,
                          __section_pinned__: !prev.__section_pinned__
                        }))
                      }
                      type="button"
                    >
                      <IconChevronDown
                        className={cn(
                          'shrink-0 text-aro-ink-4 transition-transform duration-aro-slow',
                          isPinnedFolded && '-rotate-90'
                        )}
                        size={12}
                      />
                      <IconPin className="shrink-0 text-aro-amber-soft" size={12} />
                      <span className="text-aro-xs font-medium text-aro-ink-3 group-hover/section:text-aro-ink transition-colors">
                        Pinned
                      </span>
                      <span className="ml-auto shrink-0 text-aro-xs text-aro-ink-4">
                        {totalPinnedCount}
                      </span>
                    </button>

                    {!isPinnedFolded && (
                      <div className="mt-0.5 space-y-0.5">
                        {/* Pinned Projects */}
                        {pinnedProjectsList.map(renderProjectGroup)}

                        {/* Pinned Sessions */}
                        {pinnedSessions.map(renderSessionRow)}
                      </div>
                    )}
                  </div>
                )}

                {/* ── 2. PROJECTS SECTION (Collapsible with Down Arrow) ── */}
                <div className="aro-projects-section mt-2 mb-2" hidden={!projectGroups.length && !search}>
                  <div className="flex items-center justify-between">
                    <button
                      aria-label={`${isProjectsFolded ? 'Expand' : 'Collapse'} Projects`}
                      className="flex min-w-0 flex-1 items-center gap-1.5 rounded-control px-2 py-1 text-left transition-colors hover:bg-aro-hover/60 group/section"
                      data-sidebar-section-heading="projects"
                      onClick={() =>
                        setFolds(prev => ({
                          ...prev,
                          __section_projects__: !prev.__section_projects__
                        }))
                      }
                      type="button"
                    >
                      <IconChevronDown
                        className={cn(
                          'shrink-0 text-aro-ink-4 transition-transform duration-aro-slow',
                          isProjectsFolded && '-rotate-90'
                        )}
                        size={12}
                      />
                      <span className="text-aro-xs font-medium text-aro-ink-3 group-hover/section:text-aro-ink transition-colors">
                        Projects
                      </span>
                      <span className="ml-auto shrink-0 text-aro-xs text-aro-ink-4">
                        {effectiveProjects.length}
                      </span>
                    </button>

                    <div className="flex items-center gap-0.5 mr-1">
                      <Tip label={t.aroSidebar.newProject}>
                        <button
                          aria-label={t.aroSidebar.newProject}
                          className="flex size-[20px] shrink-0 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors"
                          onClick={() => openProjectCreate()}
                          type="button"
                        >
                          <IconPlus size={12} />
                        </button>
                      </Tip>

                      <Menu
                        align="right"
                        trigger={open => (
                          <button
                            aria-label={t.aroSidebar.sessionListOptions}
                            className={cn(
                              'flex size-[20px] shrink-0 items-center justify-center rounded-control text-aro-ink-4 hover:bg-aro-hover hover:text-aro-ink transition-colors',
                              open && 'text-aro-ink'
                            )}
                            type="button"
                          >
                            <IconMore size={12} />
                          </button>
                        )}
                        width={175}
                      >
                        {close => (
                          <MenuItem
                            icon={<IconArchive size={12} />}
                            label={archiveMode ? 'Active sessions' : 'Archived sessions'}
                            onClick={() => {
                              setArchiveMode(!archiveMode)
                              close()
                            }}
                          />
                        )}
                      </Menu>
                    </div>
                  </div>

                  {!isProjectsFolded && (
                    <div className="mt-0.5 space-y-0.5">{projectGroups.map(renderProjectGroup)}</div>
                  )}
                </div>

                {/* Tasks outside any project, live ones first */}
                {taskSessions.length > 0 && (
                  <div className="mt-2" data-sidebar-tasks>
                    <button
                      aria-expanded={!isTasksFolded}
                      className="flex w-full min-w-0 items-center gap-1.5 rounded-control px-2 py-1 text-left transition-colors hover:bg-aro-hover/60"
                      data-sidebar-section-heading="tasks"
                      onClick={() => setFolds(prev => ({ ...prev, __section_tasks__: !isTasksFolded }))}
                      type="button"
                    >
                      <IconChevronDown
                        className={cn(
                          'shrink-0 text-aro-ink-4 transition-transform duration-aro-slow',
                          isTasksFolded && '-rotate-90'
                        )}
                        size={12}
                      />
                      <span className="text-aro-xs font-semibold text-aro-ink-3">
                        {projectGroups.length ? t.aroSidebar.noFolder : t.aroSidebar.tasks}
                      </span>
                    </button>
                    {!isTasksFolded && (
                      <>
                        <div className="space-y-0.5">
                          {(search.trim() || showAllTasks ? taskSessions : taskSessions.slice(0, TASKS_SHOWN)).map(
                            renderSessionRow
                          )}
                        </div>
                        {!search.trim() && taskSessions.length > TASKS_SHOWN ? (
                          <button
                            className="aro-show-more-row"
                            onClick={() => setShowAllTasks(open => !open)}
                            type="button"
                          >
                            {showAllTasks
                              ? t.aroSidebar.showLess
                              : t.aroSidebar.showMore(taskSessions.length - TASKS_SHOWN)}
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                )}

                {search && !visibleSessions.length && (
                  <p className="py-6 text-center text-aro-xs text-aro-ink-4">{t.aroSidebar.noMatchingSessions}</p>
                )}

                {/* Frozen & Segregated Audit Drawer */}
                {renderAuditDrawer()}
              </>
            )}
          </div>
        </>
      ) : (
        /* ══════════════════════════════════════════════════════════════
           BOTS WORKSPACE: Agents, Bot Roster, Companion Conversations
           ══════════════════════════════════════════════════════════════ */
        <>
          {/* Primary Action: New Bot Chat (⌘N) + Search Bots */}
          <div className="sidebar-primary-actions">
            <button className="new-session-action" onClick={() => handleNewSession()} type="button">
              <NotePencil size={16} />
              <span className="rail-label">{t.aroSidebar.newBotChat}</span>
              <span className="rail-kbd ml-auto text-aro-xs text-aro-ink-4">⌘N</span>
            </button>

            <div className="sidebar-search-wrap">
              <IconSearch
                className="pointer-events-none absolute top-1/2 left-[10px] -translate-y-1/2 text-aro-ink-4"
                size={13}
              />
              <input
                className="sidebar-search"
                onChange={e => setSearch(e.target.value)}
                placeholder={t.aroSidebar.searchBots}
                type="text"
                value={search}
              />
            </div>
          </div>

          {/* Bots List & Companion Chats */}
          <div className="aro-scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-3" ref={listRef}>
            {/* Bot Roster Heading */}
            <div className="sidebar-projects-heading">
              <span className="rail-label">Bot Roster (Agents)</span>
              <span className="ml-auto text-aro-xs text-aro-ink-4">
                {profiles.length} {profiles.length === 1 ? 'bot' : 'bots'}
              </span>
            </div>

            {/* Profiles / Bots list */}
            <div className="space-y-0.5 mb-3">
              {profiles.map(p => {
                const isActive = p.name === currentProfileName
                const pColor = getAvatarColor(p.name)
                const pLabel = profileLabel(p)
                const pInitials = getInitials(pLabel)
                const pRole = p.role || (p.model ? p.model.split('/').pop() : 'Agent Bot')

                return (
                  <div
                    className={cn('bot-roster-row group', isActive && 'selected')}
                    key={p.name}
                    onClick={() => {
                      selectProfile(p.name)
                    }}
                    title={`Switch active bot to ${pLabel}`}
                  >
                    <span
                      className="relative flex size-6 shrink-0 items-center justify-center rounded-full text-aro-xs font-semibold text-white shadow-(--aro-shadow-e1)"
                      style={{ backgroundColor: pColor }}
                    >
                      {pInitials}
                      <span
                        className={cn(
                          'absolute -bottom-0.5 -right-0.5 size-[6px] rounded-full ring-1 ring-aro-sunken',
                          isActive ? 'bg-aro-mint' : 'bg-aro-ink-4'
                        )}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-aro-sm font-medium text-aro-ink-2 group-hover:text-aro-ink">
                          {pLabel}
                        </span>
                        {isActive && (
                          <span className="rounded-control bg-aro-mint/15 px-1 py-0.2 text-aro-xs font-medium text-aro-mint">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="block truncate text-aro-xs text-aro-ink-4">{pRole}</span>
                    </div>
                  </div>
                )
              })}
              {profiles.length === 0 && (
                <p className="py-3 text-center text-aro-xs text-aro-ink-4">{t.aroSidebar.noBotProfiles}</p>
              )}
            </div>

            {/* Bot Conversations Heading */}
            <div className="sidebar-projects-heading">
              <span className="rail-label">{t.aroSidebar.botConversations}</span>
              <span className="ml-auto text-aro-xs text-aro-ink-4">{botSessions.length}</span>
            </div>

            {/* Bot Sessions */}
            {botSessions.length > 0 ? (
              <div className="space-y-0.5">{botSessions.map(renderSessionRow)}</div>
            ) : (
              <div className="py-6 px-4 text-center">
                <p className="text-aro-sm font-medium text-aro-ink-3">{t.aroSidebar.noBotConversations}</p>
                <p className="mt-1 text-aro-xs text-aro-ink-4">{t.aroSidebar.pickBotHint}</p>
                <button
                  className="mt-3 inline-flex items-center gap-1.5 rounded-control border border-aro-line bg-aro-raise px-3 py-1.5 text-aro-sm font-medium text-aro-ink-2 hover:bg-aro-hover hover:text-aro-ink transition-colors cursor-pointer"
                  onClick={() => handleNewSession()}
                  type="button"
                >
                  <NotePencil size={14} />
                  <span>{t.aroSidebar.startBotChat}</span>
                </button>
              </div>
            )}

            {/* Frozen & Segregated Audit Drawer */}
            {renderAuditDrawer()}
          </div>
        </>
      )}

      {/* ── Codex footer: who is signed in, which model, and Settings (rev3 prototype) ── */}
      <div className="aro-user-card">
        <CodexProfileMenu
          detail={modelReady ? (currentModel ? displayModelName(currentModel) : t.aroSidebar.noModelYet) : undefined}
          name={machineUser || profileDisplayName || 'OLYQA'}
          variant="card"
        />
        {!modelReady && (
          <button className="aro-user-signin" onClick={() => startManualOnboarding(null)} type="button">
            {t.aroSidebar.signIn}
          </button>
        )}
        <Tip label={t.aroSidebar.openSettings}>
          <button
            aria-current={onSettings ? 'page' : undefined}
            aria-label={t.aroSidebar.openSettings}
            className="aro-user-settings"
            onClick={() => navigate(SETTINGS_ROUTE)}
            type="button"
          >
            <IconSliders size={16} />
          </button>
        </Tip>
      </div>

      {/* ── Footer: Profile Control + Settings ── */}
      <div className="sidebar-footer">
        {/* Profile Control */}
        <div className="mb-2">
          <Menu
            align="left"
            className="w-full"
            trigger={open => (
              <button
                aria-label={`Profile: ${profileDisplayName || botName}`}
                className={cn(
                  'group flex h-[36px] w-full cursor-pointer items-center gap-2.5 rounded-panel px-2 text-aro-sm text-aro-ink-2 transition-colors hover:bg-aro-hover hover:text-aro-ink',
                  open && 'bg-aro-hover text-aro-ink'
                )}
                type="button"
              >
                <span
                  className="relative flex size-6 shrink-0 items-center justify-center rounded-full text-aro-xs font-semibold text-white shadow-(--aro-shadow-e1)"
                  style={{ backgroundColor: botAvatarColor }}
                >
                  {botInitials}
                  <span className="absolute -bottom-0.5 -right-0.5 size-[6px] rounded-full bg-aro-mint ring-1 ring-aro-sunken" />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium text-aro-ink leading-tight text-aro-sm">
                    {profileDisplayName || botName}
                  </span>
                  <span className="block truncate text-aro-xs text-aro-ink-4 leading-tight">
                    {matchedProfile?.role || 'OLYQA Agent Bot'}
                  </span>
                </span>
                <IconChevronDown
                  className="text-aro-ink-4 shrink-0 transition-transform group-hover:text-aro-ink-2"
                  size={11}
                />
              </button>
            )}
            width={245}
          >
            {close => (
              <div className="p-1 space-y-1">
                <div className="flex items-center gap-2 rounded-control bg-aro-sunken p-2">
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-aro-xs font-semibold text-white shadow-(--aro-shadow-e1)"
                    style={{ backgroundColor: botAvatarColor }}
                  >
                    {botInitials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-aro-sm font-semibold text-aro-ink">
                      {profileDisplayName || botName}
                    </span>
                    <span className="block truncate text-aro-xs text-aro-ink-4">
                      {matchedProfile?.role || 'OLYQA Agent Bot'}
                    </span>
                  </div>
                </div>

                {profiles.length > 0 && (
                  <>
                    <MenuLabel>{t.aroSidebar.switchProfile}</MenuLabel>
                    {profiles.map(p => (
                      <MenuItem
                        active={p.name === currentProfileName}
                        icon={
                          <span className="size-2 rounded-full" style={{ backgroundColor: getAvatarColor(p.name) }} />
                        }
                        key={p.name}
                        label={profileLabel(p)}
                        onClick={() => {
                          selectProfile(p.name)
                          close()
                        }}
                      />
                    ))}
                  </>
                )}

                <MenuSep />
                <MenuItem
                  icon={<IconSettings size={12} />}
                  label={t.aroSidebar.settings}
                  onClick={() => {
                    navigate(SETTINGS_ROUTE)
                    close()
                  }}
                />
              </div>
            )}
          </Menu>
        </div>

        {/* Settings row — same route-derived active contract as the closed
            nav rows: highlighted exactly while the router is on /settings. */}
        <button
          aria-current={onSettings ? 'page' : undefined}
          className={cn('sidebar-navigation-row', onSettings && 'active')}
          onClick={() => navigate(SETTINGS_ROUTE)}
          type="button"
        >
          <IconSettings size={15} />
          <span className="rail-label">{t.aroUi.settings}</span>
          <Kbd className="rail-kbd ml-auto">{formatCombo('mod+,')}</Kbd>
        </button>

        <p className="mt-2 px-1 text-aro-xs text-aro-ink-4">Code workspace · saved on this device</p>
      </div>

      {/* ── Modals: Rename & Delete Confirmation ── */}
      <Modal
        onClose={() => setRenamingSession(null)}
        open={Boolean(renamingSession)}
        title={t.aroSidebar.renameSessionTitle}
        width={400}
      >
        <form className="space-y-4 p-4" onSubmit={handleSaveRename}>
          <Input autoFocus onChange={e => setRenameTitle(e.target.value)} value={renameTitle} />
          <div className="flex justify-end gap-2">
            {/* type="button" is load-bearing: inside this form an untyped
                button is type="submit", and Enter's implicit submission
                clicks the first submit button — Cancel — so pressing Enter
                to save would throw the rename away (found live in the A1
                harness verification). */}
            <Button onClick={() => setRenamingSession(null)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={!renameTitle.trim()} type="submit" variant="primary">
              Save
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        onClose={() => setDeletingSession(null)}
        open={Boolean(deletingSession)}
        sub={t.aroSidebar.deleteSessionSub}
        title={t.aroSidebar.deleteSessionTitle}
        width={420}
      >
        <div className="p-4">
          <p className="text-aro-sm text-aro-ink-2">{deletingSession ? sessionTitle(deletingSession) : ''}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => setDeletingSession(null)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button onClick={handleConfirmDelete} variant="danger">
              Delete
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        onClose={() => setRenamingProject(null)}
        open={Boolean(renamingProject)}
        title={t.aroSidebar.renameProject}
        width={400}
      >
        <form
          className="space-y-4 p-4"
          onSubmit={async e => {
            e.preventDefault()

            if (renamingProject && newProjectName.trim()) {
              try {
                await renameProject(renamingProject.id, newProjectName.trim())
              } catch (err) {
                console.error('Failed to rename project:', err)
              }
            }

            setRenamingProject(null)
          }}
        >
          <Input autoFocus maxLength={60} onChange={e => setNewProjectName(e.target.value)} value={newProjectName} />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRenamingProject(null)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={!newProjectName.trim()} type="submit" variant="primary">
              Save
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        onClose={() => setDeletingProject(null)}
        open={Boolean(deletingProject)}
        sub={t.aroSidebar.deleteProjectSub}
        title={t.aroSidebar.deleteProjectTitle}
        width={420}
      >
        <div className="p-4">
          <p className="text-aro-sm text-aro-ink-2 font-medium">{deletingProject?.name}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => setDeletingProject(null)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (deletingProject) {
                  const pid = deletingProject.id
                  const pname = deletingProject.name

                  try {
                    removeProjectFromMap(pid)

                    if ($aroDraftProjectId.get() === pid) {
                      setAroDraftProject(null)
                    }

                    if ($activeProjectId.get() === pid) {
                      $activeProjectId.set(null)
                      exitProjectScope()
                      void setActiveProject(null).catch(() => {})
                    }

                    await deleteProject(pid)
                    notify({ kind: 'info', message: `Project '${pname}' deleted` })
                  } catch (err) {
                    console.error('Failed to delete project on backend, removing locally:', err)
                    $projects.set($projects.get().filter(p => p.id !== pid))
                    $projectTree.set($projectTree.get().filter(p => p.id !== pid))
                    notify({ kind: 'info', message: `Project '${pname}' removed` })
                  } finally {
                    void refreshProjects().catch(() => {})
                    void refreshProjectTree().catch(() => {})
                  }

                  setDeletingProject(null)
                }
              }}
              variant="danger"
            >
              Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* OLYQA Project Creation & Renaming Dialog */}
      <AroProjectDialog />
      {/* Git Worktree Branch Dialog */}
      <WorktreeDialog />
    </aside>
  )
}
