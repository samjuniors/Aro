/**
 * ARO TITLEBAR — Desktop Shell Header (Prototype Parity)
 *
 * Provides the unified top bar from the OLYQA Workbench prototype, fully wired
 * to the Hermes Electron application engine:
 *
 *  · Left:
 *      - Sidebar toggle (toggleLeftSide / $leftSideOpen)
 *      - Product mode switcher [Code | Agent]
 *      - Active Project / Session title + Bot identity badge + live Git branch
 *  · Center:
 *      - Global search pill (openCommandPalette / ⌘K)
 *  · Right:
 *      - Keyboard shortcuts (⌘/)
 *      - Quick Settings popover (5 OLYQA themes, Terminal toggle, Workspace toggle,
 *        Status bar toggle, Voice orb toggle, link to Settings)
 *      - Safe insets for native Windows/macOS titlebar controls & window dragging
 */

import './titlebar.css'

import { useStore } from '@nanostores/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { PanelToggle } from '@/app/chat/work-chips'
import { toggleTerminalPane } from '@/app/right-sidebar/terminal/reveal-focus'
import { appViewForPath, isOverlayView, SETTINGS_ROUTE } from '@/app/routes'
import { useWindowControlsOverlayWidth } from '@/app/shell/hooks/use-window-controls-overlay-width'
import { titlebarControlsPosition, titlebarToolsRightCss } from '@/app/shell/titlebar'
import { $titlebarActionsSlot, $titlebarPanelSlot, $titlebarPanelWidth, $titlebarTitleSlot } from '@/app/shell/titlebar-slots'
import { $paneVisible } from '@/components/pane-shell/tree/store'
import { $workspaceOwnerLabels } from '@/components/pane-shell/workspace-scope'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { openCommandPalette } from '@/store/command-palette'
import { $fileBrowserOpen, $leftSideOpen, toggleLeftSide, toggleRightSide } from '@/store/layout'
import { $activeGatewayProfile, $profiles, profileLabel, selectProfile } from '@/store/profile'
import { $projectScope } from '@/store/project-scope'
import { $projectOwnerBySessionId, $projects } from '@/store/projects'
import { $connection, $currentCwd, $selectedStoredSessionId, $sessions } from '@/store/session'
import { $botChatScopes } from '@/store/session-states'
import { $statusbarVisible } from '@/store/statusbar-prefs'
import { useTheme } from '@/themes/context'

import { CodexWindowToolbar } from './CodexNavigation'
import { AroCostHud } from './CostHud'
import {
  IconCheck,
  IconChevronDown,
  IconMic,
  IconPanelLeft,
  IconSearch,
  IconSettings,
  IconTerminal,
  LogoMark
} from './Icons'
import { $aroProductMode } from './mode'
import {
  $aroDraftProjectId,
  $aroSessionProjectMap,
  resolveAroDraftProjectId,
  resolveAroSessionProjectId
} from './project-session-map'
import { IconButton, Kbd } from './ui'
import { WorkspaceModeMenu } from './WorkspaceModeMenu'

export interface AroThemeOption {
  id: string
  label: string
  swatch: [string, string, string]
}

export const ARO_THEMES: AroThemeOption[] = [
  { id: 'charcoal', label: 'Charcoal', swatch: ['#181818', '#363636', '#2c67c5'] }, // design-allow: prototype theme swatches
  { id: 'obsidian', label: 'Obsidian', swatch: ['#0b0d11', '#12151c', '#7c6bff'] },
  { id: 'daylight', label: 'Daylight', swatch: ['#f8f9fb', '#ffffff', '#6366f1'] },
  { id: 'nord', label: 'Nord', swatch: ['#242933', '#2e3440', '#88c0d0'] },
  { id: 'ember', label: 'Ember', swatch: ['#120d0a', '#1a130e', '#f97316'] },
  { id: 'paper', label: 'Paper', swatch: ['#f4efe6', '#faf7f2', '#d97706'] },
  { id: 'ink', label: 'Ink', swatch: ['#14110d', '#1c1813', '#e8663a'] } // design-allow: prototype theme swatches
]

function getAvatarColor(name: string): string {
  const colors = ['#7c6bff', '#10b981', '#35d6c4', '#f97316', '#ec4899', '#3b82f6', '#8b5cf6']
  let hash = 0

  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }

  return colors[Math.abs(hash) % colors.length]
}

function getInitials(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9]/g, ' ').trim()
  const parts = clean.split(/\s+/).filter(Boolean)

  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }

  return (clean.slice(0, 2) || 'AR').toUpperCase()
}

// Stable refs: an inline one would null the slot and remount the chat header on every title bar render.
const setTitleSlot = (node: HTMLElement | null) => $titlebarTitleSlot.set(node)
const setActionsSlot = (node: HTMLElement | null) => $titlebarActionsSlot.set(node)
const setPanelSlot = (node: HTMLElement | null) => $titlebarPanelSlot.set(node)

export function AroTitlebar() {
  const { pathname } = useLocation()
  const { t } = useI18n()
  const navigate = useNavigate()

  // Hermes Layout & Session Stores
  const leftSideOpen = useStore($leftSideOpen)
  const fileBrowserOpen = useStore($fileBrowserOpen)
  const statusbarVisible = useStore($statusbarVisible)
  const selectedSessionId = useStore($selectedStoredSessionId)
  const sessions = useStore($sessions)
  const currentCwd = useStore($currentCwd)
  const botChatScopes = useStore($botChatScopes)
  const connection = useStore($connection)
  const panelWidth = useStore($titlebarPanelWidth)
  const view = appViewForPath(pathname)
  // Overlays cover the panel; pages stand beside it, so its tabs stay.
  const covered = isOverlayView(view)
  const mainChatShown = useStore($paneVisible('workspace')) && view === 'chat'

  // Hermes Agent/Bot Stores
  const profiles = useStore($profiles)
  const activeGatewayProfile = useStore($activeGatewayProfile)
  const workspaceOwnerLabels = useStore($workspaceOwnerLabels)

  // Shared product mode (Code = Sessions vs Bots = Agents)
  const product = useStore($aroProductMode)

  const { themeName, setTheme } = useTheme()

  // Active theme
  const [activeTheme, setActiveTheme] = useState<string>(() => {
    return (
      (typeof window !== 'undefined' && localStorage.getItem('aro.theme')) ||
      themeName ||
      document.documentElement.dataset.theme ||
      'obsidian'
    )
  })

  useEffect(() => {
    if (themeName && themeName !== activeTheme) {
      setActiveTheme(themeName)
    }
  }, [themeName, activeTheme])

  const handleSetTheme = (themeId: string) => {
    setActiveTheme(themeId)
    document.documentElement.dataset.theme = themeId
    const isLight = themeId === 'daylight' || themeId === 'paper'
    document.documentElement.classList.toggle('dark', !isLight)
    document.documentElement.style.setProperty('color-scheme', isLight ? 'light' : 'dark')

    try {
      localStorage.setItem('aro.theme', themeId)
      localStorage.setItem('conductor.theme', themeId)
      localStorage.setItem('hermes-desktop-theme-v2', themeId)
      window.dispatchEvent(new CustomEvent('aro:theme', { detail: themeId }))
    } catch {
      // ignore
    }

    setTheme(themeId)
  }

  useEffect(() => {
    const onThemeChange = () => {
      const current = localStorage.getItem('aro.theme') || document.documentElement.dataset.theme || 'obsidian'
      setActiveTheme(current)
    }

    window.addEventListener('aro:theme', onThemeChange)
    window.addEventListener('storage', onThemeChange)

    return () => {
      window.removeEventListener('aro:theme', onThemeChange)
      window.removeEventListener('storage', onThemeChange)
    }
  }, [])

  // Voice orb toggle state
  const [voiceOrbOn, setVoiceOrbOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('conductor.voice.orb') !== 'false'
    } catch {
      return true
    }
  })

  const toggleVoiceOrb = () => {
    const next = !voiceOrbOn
    setVoiceOrbOn(next)

    try {
      localStorage.setItem('conductor.voice.orb', String(next))
      window.dispatchEvent(new CustomEvent('conductor:voice:orb', { detail: next }))
    } catch {
      // ignore
    }
  }

  // Active session and bot recognition (Session + Agent = Bot)
  const activeSession = sessions.find(s => s.id === selectedSessionId)
  const isDraftSession = !activeSession || activeSession.id.startsWith('draft_')
  const sessionName = activeSession ? sessionTitle(activeSession) : ''
  const botScope = selectedSessionId ? botChatScopes[selectedSessionId] : undefined

  // Determine current active Bot identity:
  const currentProfileName = activeSession?.profile || activeGatewayProfile || 'default'
  const matchedProfile = profiles.find(p => p.name === currentProfileName)

  const profileDisplayName = matchedProfile
    ? profileLabel(matchedProfile)
    : currentProfileName !== 'default'
      ? currentProfileName
      : ''

  const botDisplayName =
    workspaceOwnerLabels.default ||
    botScope?.workspaceTabTitle ||
    profileDisplayName ||
    'OLYQA'

  const botName = botDisplayName
  const botInitials = getInitials(profileDisplayName || botName || 'OLYQA')
  const botAvatarColor = getAvatarColor(profileDisplayName || botName || 'default')

  const [profilePopoverOpen, setProfilePopoverOpen] = useState(false)

  const projects = useStore($projects)
  const projectOwners = useStore($projectOwnerBySessionId)
  const aroSessionProjectMap = useStore($aroSessionProjectMap)
  const aroDraftProjectId = useStore($aroDraftProjectId)
  const projectScope = useStore($projectScope)

  const activeProject = useMemo(() => {
    const pId = activeSession
      ? activeSession.id.startsWith('draft_')
        ? aroSessionProjectMap[activeSession.id] || resolveAroDraftProjectId(aroDraftProjectId, projectScope)
        : resolveAroSessionProjectId(activeSession, projects, projectOwners, aroSessionProjectMap)
      : resolveAroDraftProjectId(aroDraftProjectId, projectScope)

    return pId ? projects.find(p => p.id === pId) : null
  }, [activeSession, aroDraftProjectId, aroSessionProjectMap, projectOwners, projectScope, projects])

  // Project directory name from cwd if available
  const projectName =
    activeProject?.name ||
    (currentCwd ? currentCwd.replace(/\\/g, '/').split('/').filter(Boolean).pop() || 'OLYQA' : 'OLYQA')

  // Platform Window Controls clearance
  const controlsPos = titlebarControlsPosition(connection?.windowButtonPosition, Boolean(connection?.isFullscreen))
  const measuredOverlayWidth = useWindowControlsOverlayWidth()
  const nativeOverlayWidth = measuredOverlayWidth ?? connection?.nativeOverlayWidth ?? 0

  const titlebarChrome = {
    darwinMajor: connection?.darwinMajor ?? 0,
    isFullscreen: Boolean(connection?.isFullscreen),
    windowButtonPosition: connection?.windowButtonPosition
  }

  const titlebarToolsRight = titlebarToolsRightCss(nativeOverlayWidth, titlebarChrome)

  // Quick settings open state
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false)

  const handleToggleTerminal = useCallback(() => {
    toggleTerminalPane()
  }, [])

  const handleToggleStatusbar = useCallback(() => {
    $statusbarVisible.set(!$statusbarVisible.get())
  }, [])

  return (
    <header
      className="app-titlebar minimal-titlebar"
      data-panel-tabs={panelWidth > 0 ? '' : undefined}
      style={{
        paddingLeft: controlsPos.left > 14 ? `${controlsPos.left + 8}px` : '10px',
        paddingRight: titlebarToolsRight,
        ['--aro-panel-w' as string]: `${panelWidth}px`
      }}
    >
      <CodexWindowToolbar />
      {/* The open chat's title and buttons, drawn here by SessionHeader so the window has one header row. */}
      <div className="aro-titlebar-chat" hidden={covered}>
        <div className="aro-titlebar-chat-title" ref={setTitleSlot} />
        <div className="aro-titlebar-chat-actions" ref={setActionsSlot} />
        {/* A page or another chat tab is in front: no chat header fills the bar, so it keeps the panel's toggle itself. */}
        {!mainChatShown && (
          <div className="aro-titlebar-chat-actions">
            <PanelToggle />
          </div>
        )}
      </div>
      <div className="aro-titlebar-panel" hidden={covered || panelWidth === 0} ref={setPanelSlot} />
      {/* ── Left Area: Sidebar toggle + Clean OLYQA Branding ── */}
      <div className="flex items-center gap-2 shrink-0" data-no-drag>
        {!leftSideOpen && (
          <Tip label={t.aroTitlebar.showSidebarTip} side="bottom">
            <IconButton icon={IconPanelLeft} label={t.aroTitlebar.showSidebar} onClick={() => toggleLeftSide()} size={28} />
          </Tip>
        )}

        <div className="flex items-center gap-1.5 px-1 select-none">
          <LogoMark size={18} />
          <span className="font-semibold text-aro-xs tracking-tight text-aro-ink font-aro-display">
            OLYQA
          </span>
        </div>
        <WorkspaceModeMenu variant="titlebar" />
      </div>

      <div className="titlebar-spacer" />

      {/* ── Center Area: Project Name ── */}
      <div className="shrink-0 flex items-center justify-center select-none" data-no-drag>
        <div className="flex items-center gap-2 px-3.5 py-1 rounded-control bg-aro-sunken border border-aro-line shadow-xs">
          <span
            className="size-2 rounded-full shrink-0 shadow-(--aro-shadow-e1)"
            style={{
              backgroundColor: product === 'bots' ? 'var(--aro-cyan)' : activeProject?.color || 'var(--aro-mint)'
            }}
            title={product === 'bots' ? `Bot: ${botName}` : `Project: ${projectName}`}
          />
          <span className="text-aro-xs font-semibold tracking-tight text-aro-ink max-w-[280px] truncate">
            {product === 'bots' ? botName : projectName}
          </span>
          {sessionName && !isDraftSession && (
            <>
              <span className="text-aro-ink-4 text-aro-xs">/</span>
              <span className="text-aro-xs font-medium text-aro-ink-3 max-w-[180px] truncate" title={sessionName}>
                {sessionName}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="titlebar-spacer" />

      {/* ── Right Area: Search Icon + Cost HUD + Profile/Bot + Quick Settings + Window Chrome Clearance ── */}
      <div className="flex items-center gap-1.5 shrink-0" data-no-drag>
        {/* Search icon button */}
        <Tip label={t.aroTitlebar.searchTip} side="bottom">
          <IconButton icon={IconSearch} label={t.aroTitlebar.search} onClick={event => openCommandPalette(event.currentTarget)} size={28} />
        </Tip>

        {/* Ambient Token / Cost HUD & Quota Guard (Slice 13.S2) */}
        <AroCostHud />

        {/* Active Profile / Agent Bot Switcher */}
        <Popover onOpenChange={setProfilePopoverOpen} open={profilePopoverOpen}>
          <Tip label={`Profile: ${profileDisplayName || botName} · Switch profile`} side="bottom">
            <PopoverTrigger asChild>
              <button
                aria-label={`Profile: ${profileDisplayName || botName}`}
                className="titlebar-profile-btn"
                type="button"
              >
                <span className="titlebar-profile-avatar" style={{ backgroundColor: botAvatarColor }}>
                  {botInitials}
                  <span className="titlebar-profile-status" />
                </span>
                <span className="max-w-[85px] truncate font-medium text-aro-ink hidden sm:inline">
                  {profileDisplayName || botName}
                </span>
                <IconChevronDown className="text-aro-ink-4 shrink-0" size={10} />
              </button>
            </PopoverTrigger>
          </Tip>
          <PopoverContent
            align="end"
            className="w-68 p-1.5 bg-aro-overlay border border-aro-line text-aro-ink shadow-aro-e4 rounded-overlay"
            side="bottom"
            sideOffset={6}
          >
            {/* Identity Card */}
            <div className="flex items-center gap-2.5 rounded-panel bg-aro-sunken p-2">
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-aro-xs font-bold text-white shadow-(--aro-shadow-e1)"
                style={{ backgroundColor: botAvatarColor }}
              >
                {botInitials}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-aro-sm font-semibold text-aro-ink">
                    {profileDisplayName || botName}
                  </span>
                  <span className="rounded-control bg-aro-iris-soft/15 px-1 py-0.5 font-aro-mono text-aro-xs font-semibold text-aro-iris uppercase">
                    Agent
                  </span>
                </div>
                <span className="block truncate text-aro-xs text-aro-ink-4">
                  {matchedProfile?.role || 'OLYQA Agent Bot'}
                </span>
              </div>
            </div>

            {/* Profile / Bot Roster */}
            {profiles.length > 0 && (
              <>
                <div className="px-2 pt-2 pb-1 font-aro-mono text-aro-xs font-semibold tracking-[.14em] text-aro-ink-4 uppercase">
                  Switch Bot Profile
                </div>
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {profiles.map(p => {
                    const isSelected = p.name === currentProfileName
                    const label = profileLabel(p)

                    return (
                      <button
                        className="quick-toggle-row"
                        key={p.name}
                        onClick={() => {
                          selectProfile(p.name)
                          setProfilePopoverOpen(false)
                        }}
                        type="button"
                      >
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: getAvatarColor(p.name) }}
                        />
                        <span className="flex-1 truncate">{label}</span>
                        {isSelected && <IconCheck className="text-aro-iris" size={12} />}
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            <div className="my-1 h-px bg-aro-line-soft" />

            {/* Manage Models & Agents */}
            <button
              className="quick-link-row"
              onClick={() => {
                setProfilePopoverOpen(false)
                navigate(SETTINGS_ROUTE)
              }}
              type="button"
            >
              <IconSettings className="shrink-0 text-aro-ink-4" size={13} />
              <span className="flex-1">{t.aroTitlebar.manageModels}</span>
            </button>
          </PopoverContent>
        </Popover>

        {/* Quick Settings Popover Menu */}
        <Popover onOpenChange={setQuickSettingsOpen} open={quickSettingsOpen}>
          <PopoverTrigger asChild>
            <IconButton active={quickSettingsOpen} icon={IconSettings} label={t.aroTitlebar.quickSettings} size={28} />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-64 p-1.5 bg-aro-overlay border border-aro-line text-aro-ink shadow-aro-e4 rounded-overlay"
            side="bottom"
            sideOffset={6}
          >
            <div className="px-2 pt-1 pb-1 font-aro-mono text-aro-xs font-semibold tracking-[.14em] text-aro-ink-4 uppercase">
              Themes
            </div>

            <div aria-label={t.aroTitlebar.themeSwitcher} className="quick-theme-row" role="group">
              {ARO_THEMES.map(t => (
                <button
                  aria-label={`Theme: ${t.label}`}
                  aria-pressed={activeTheme === t.id}
                  className={`quick-theme-dot ${activeTheme === t.id ? 'is-active' : ''}`}
                  key={t.id}
                  onClick={() => handleSetTheme(t.id)}
                  type="button"
                >
                  <i style={{ ['--dot' as string]: t.swatch[2] }} />
                </button>
              ))}
            </div>

            <div className="my-1 h-px bg-aro-line-soft" />

            {/* Toggles */}
            <button className="quick-toggle-row" onClick={() => toggleRightSide()} type="button">
              <span className="quick-toggle-box">{fileBrowserOpen && <IconCheck size={9} />}</span>
              <span className="flex-1">{t.aroTitlebar.workspacePanel}</span>
              <span className="font-aro-mono text-aro-xs text-aro-ink-4">⌘L</span>
            </button>

            <button className="quick-toggle-row" onClick={handleToggleTerminal} type="button">
              <span className="quick-toggle-box">
                <IconTerminal size={9} />
              </span>
              <span className="flex-1">{t.aroTitlebar.terminal}</span>
              <span className="font-aro-mono text-aro-xs text-aro-ink-4">⌃`</span>
            </button>

            <button className="quick-toggle-row" onClick={handleToggleStatusbar} type="button">
              <span className="quick-toggle-box">{statusbarVisible && <IconCheck size={9} />}</span>
              <span className="flex-1">{t.aroTitlebar.statusBar}</span>
            </button>

            <button className="quick-toggle-row" onClick={toggleVoiceOrb} type="button">
              <span className="quick-toggle-box">{voiceOrbOn && <IconCheck size={9} />}</span>
              <span className="flex-1">{t.aroTitlebar.voiceOrb}</span>
              <IconMic className="text-aro-ink-4" size={12} />
            </button>

            <div className="my-1 h-px bg-aro-line-soft" />

            {/* Full Settings Link */}
            <button
              className="quick-link-row"
              onClick={() => {
                setQuickSettingsOpen(false)
                navigate(SETTINGS_ROUTE)
              }}
              type="button"
            >
              <IconSettings className="shrink-0 text-aro-ink-4" size={13} />
              <span className="flex-1">{t.aroTitlebar.openFullSettings}</span>
              <Kbd>⌘,</Kbd>
            </button>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  )
}
