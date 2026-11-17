import {
  IconArrowLeft,
  IconArrowRight,
  IconBooks,
  IconClock,
  IconDots,
  IconFiles,
  IconHome,
  IconHomeFilled,
  IconLayoutSidebar,
  IconMessage2,
  IconMessages,
  IconPuzzle,
  IconSettings
} from '@tabler/icons-react'
import { Menubar } from 'radix-ui'
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { appViewForPath, ARTIFACTS_ROUTE, CAPABILITIES_ROUTE, COMMAND_CENTER_ROUTE, CRON_ROUTE, navigateToWorkspacePage, NEW_CHAT_ROUTE, PROFILES_ROUTE, SETTINGS_ROUTE } from '@/app/routes'
import { menuItemClass, menuItemFocusClass, menuMotionClass, menuSurfaceClass } from '@/components/ui/menu'
import { openCommandPalette } from '@/store/command-palette'
import { requestFreshSession } from '@/store/profile'
import { useTheme } from '@/themes'

import { CodexProfileMenu } from './CodexProfileMenu'
import { toggleAroSidebar } from './mode'
import { useCodexCompactWorkspace } from './use-codex-compact-workspace'
import { WorkspaceModeMenu } from './WorkspaceModeMenu'

const destinations = [
  { icon: IconHome, charcoalIcon: IconHomeFilled, label: 'Home', path: NEW_CHAT_ROUTE, tooltip: 'Home (Ctrl+N)' },
  { icon: IconMessage2, charcoalIcon: IconMessages, label: 'Chats', path: `${COMMAND_CENTER_ROUTE}?section=sessions`, tooltip: 'Chats' },
  { icon: IconClock, label: 'Scheduled tasks', path: CRON_ROUTE, tooltip: 'Scheduled tasks' },
  { icon: IconPuzzle, charcoalIcon: IconBooks, label: 'Skills and connectors', path: CAPABILITIES_ROUTE, tooltip: 'Skills and connectors' },
  { icon: IconFiles, label: 'Artifacts', path: ARTIFACTS_ROUTE, tooltip: 'Artifacts' }
]

export function CodexNavigation() {
  useCodexCompactWorkspace()
  const { themeName } = useTheme()
  useEffect(() => {
    const toggleFullscreen = (event: KeyboardEvent) => {
      if (event.key !== 'F11' || event.repeat || !window.hermesDesktop?.windowControls.toggleFullscreen) { return }
      event.preventDefault()
      window.hermesDesktop.windowControls.toggleFullscreen()
    }

    window.addEventListener('keydown', toggleFullscreen)

    return () => window.removeEventListener('keydown', toggleFullscreen)
  }, [])
  const navigate = useNavigate()
  const { pathname } = useLocation()

  return (
    <nav aria-label="App navigation" className="aro-codex-rail">
      {destinations.map(item => {
        const IconComponent = themeName === 'charcoal' ? item.charcoalIcon ?? item.icon : item.icon

        const isCurrent = item.path === NEW_CHAT_ROUTE
          ? appViewForPath(pathname) === 'chat'
          : pathname === item.path.split('?')[0]

        return (
          <button
            aria-current={isCurrent ? 'page' : undefined}
            aria-label={item.label}
            key={item.path}
            onClick={() => {
              if (item.path === NEW_CHAT_ROUTE) { requestFreshSession() }
              navigateToWorkspacePage(navigate, item.path)
            }}
            title={item.tooltip}
            type="button"
          >
            <IconComponent size={18} stroke={1.6} />
          </button>
        )
      })}
      <button aria-label="Search commands" onClick={() => openCommandPalette()} title="Search commands (Ctrl+K)" type="button">
        <IconDots size={18} stroke={1.6} />
      </button>
      <WorkspaceModeMenu variant="rail" />
      <button aria-label="Settings" className="aro-codex-rail-settings" onClick={() => navigate(SETTINGS_ROUTE)} title="Settings (Ctrl+,)" type="button">
        <IconSettings size={18} stroke={1.6} />
      </button>
      <CodexProfileMenu />
    </nav>
  )
}

export function CodexWindowToolbar() {
  const navigate = useNavigate()

  const menus = [
    { label: 'File', actions: [
      { label: 'New chat', run: () => { requestFreshSession(); navigate(NEW_CHAT_ROUTE) } },
      { label: 'Manage profiles', run: () => navigate(PROFILES_ROUTE) }
    ] },
    { label: 'Edit', actions: [
      { label: 'Search commands', run: () => openCommandPalette() },
      { label: 'Keyboard shortcuts', run: () => navigate(`${SETTINGS_ROUTE}?tab=keybinds`) }
    ] },
    { label: 'View', actions: [
      { label: 'Toggle sidebar', run: toggleAroSidebar },
      { label: 'Toggle full screen', run: () => window.hermesDesktop?.windowControls.toggleFullscreen?.() },
      { label: 'Appearance', run: () => navigate(`${SETTINGS_ROUTE}?tab=config:appearance`) }
    ] },
    { label: 'Help', actions: [
      { label: 'About Aro', run: () => navigate(`${SETTINGS_ROUTE}?tab=about`) },
      { label: 'Settings', run: () => navigate(SETTINGS_ROUTE) }
    ] }
  ]

  return (
    <div className="aro-codex-window-toolbar" data-no-drag="">
      <button aria-label="Back" onClick={() => navigate(-1)} title="Back" type="button">
        <IconArrowLeft size={16} stroke={1.6} />
      </button>
      <button aria-label="Forward" onClick={() => navigate(1)} title="Forward" type="button">
        <IconArrowRight size={16} stroke={1.6} />
      </button>
      <button aria-label="Toggle sidebar" onClick={toggleAroSidebar} title="Toggle sidebar (Ctrl+B)" type="button">
        <IconLayoutSidebar size={16} stroke={1.6} />
      </button>
      <Menubar.Root aria-label="Application menu" className="flex items-center gap-1">
        {menus.map(menu => (
          <Menubar.Menu key={menu.label}>
            <Menubar.Trigger className="px-2 py-1 text-xs text-(--codex-muted) hover:text-(--aro-ink) rounded-control transition-[background-color,color] hover:bg-(--codex-context) cursor-pointer select-none">
              {menu.label}
            </Menubar.Trigger>
            <Menubar.Portal>
              <Menubar.Content align="start" className={`z-50 ${menuSurfaceClass} ${menuMotionClass} aro-codex-toolbar-menu`} sideOffset={4}>
                {menu.actions.map(action => (
                  <Menubar.Item className={`${menuItemClass} ${menuItemFocusClass}`} key={action.label} onSelect={action.run}>
                    {action.label}
                  </Menubar.Item>
                ))}
              </Menubar.Content>
            </Menubar.Portal>
          </Menubar.Menu>
        ))}
      </Menubar.Root>
    </div>
  )
}
