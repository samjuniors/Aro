import { Menubar } from 'radix-ui'
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { appViewForPath, ARTIFACTS_ROUTE, CAPABILITIES_ROUTE, COMMAND_CENTER_ROUTE, CRON_ROUTE, navigateToWorkspacePage, NEW_CHAT_ROUTE, PROFILES_ROUTE, SETTINGS_ROUTE } from '@/app/routes'
import { Codicon } from '@/components/ui/codicon'
import { menuItemClass, menuItemFocusClass, menuMotionClass, menuSurfaceClass } from '@/components/ui/menu'
import { openCommandPalette } from '@/store/command-palette'
import { toggleLeftSide } from '@/store/layout'
import { requestFreshSession } from '@/store/profile'

import { CodexProfileMenu } from './CodexProfileMenu'
import { useCodexCompactWorkspace } from './use-codex-compact-workspace'

const destinations = [
  { icon: 'home', label: 'Home', path: NEW_CHAT_ROUTE },
  { icon: 'comment-discussion', label: 'Chats', path: `${COMMAND_CENTER_ROUTE}?section=sessions` },
  { icon: 'history', label: 'Scheduled tasks', path: CRON_ROUTE },
  { icon: 'library', label: 'Skills and connectors', path: CAPABILITIES_ROUTE },
  { icon: 'files', label: 'Artifacts', path: ARTIFACTS_ROUTE }
]

export function CodexNavigation() {
  useCodexCompactWorkspace()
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
      {destinations.map(item => (
        <button
          aria-current={(item.path === NEW_CHAT_ROUTE ? appViewForPath(pathname) === 'chat' : pathname === item.path.split('?')[0]) ? 'page' : undefined}
          aria-label={item.label}
          key={item.path}
          onClick={() => {
            if (item.path === NEW_CHAT_ROUTE) { requestFreshSession() }
            navigateToWorkspacePage(navigate, item.path)
          }}
          title={item.label}
          type="button"
        >
          <Codicon name={item.icon} />
        </button>
      ))}
      <button aria-label="Search commands" onClick={() => openCommandPalette()} title="Search commands" type="button">
        <Codicon name="ellipsis" />
      </button>
      <button aria-label="Settings" className="aro-codex-rail-settings" onClick={() => navigate(SETTINGS_ROUTE)} title="Settings" type="button">
        <Codicon name="settings-gear" />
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
      { label: 'Toggle sidebar', run: () => toggleLeftSide() },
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
      <button aria-label="Back" onClick={() => navigate(-1)} title="Back" type="button"><Codicon name="arrow-left" /></button>
      <button aria-label="Forward" onClick={() => navigate(1)} title="Forward" type="button"><Codicon name="arrow-right" /></button>
      <button aria-label="Toggle sidebar" onClick={() => toggleLeftSide()} title="Toggle sidebar" type="button"><Codicon name="layout-sidebar-left" /></button>
      <Menubar.Root aria-label="Application menu" className="flex items-center gap-1">
        {menus.map(menu => <Menubar.Menu key={menu.label}>
          <Menubar.Trigger>{menu.label}</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content align="start" className={`z-50 ${menuSurfaceClass} ${menuMotionClass} aro-codex-toolbar-menu`} sideOffset={4}>
              {menu.actions.map(action => <Menubar.Item className={`${menuItemClass} ${menuItemFocusClass}`} key={action.label} onSelect={action.run}>{action.label}</Menubar.Item>)}
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>)}
      </Menubar.Root>
    </div>
  )
}
