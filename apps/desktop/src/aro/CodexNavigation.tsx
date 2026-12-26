import { useStore } from '@nanostores/react'
import {
  Books,
  CaretLeft,
  CaretRight,
  ChatCircle,
  Chats,
  Clock,
  DotsThree,
  Files,
  GearSix,
  House,
  List,
  PuzzlePiece,
  Robot,
  SidebarSimple
} from '@phosphor-icons/react'
import { Menubar } from 'radix-ui'
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

import {
  appViewForPath,
  ARTIFACTS_ROUTE,
  CAPABILITIES_ROUTE,
  COMMAND_CENTER_ROUTE,
  CRON_ROUTE,
  MESSAGING_ROUTE,
  navigateToWorkspacePage,
  NEW_CHAT_ROUTE,
  PROFILES_ROUTE,
  SETTINGS_ROUTE
} from '@/app/routes'
import { prepareDefaultNewSession } from '@/app/session/new-session-route'
import { menuItemClass, menuItemFocusClass, menuMotionClass, menuSurfaceClass } from '@/components/ui/menu'
import { Tip, TipKeybindLabel } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { showFirstSessionTour } from '@/lib/first-session-tour'
import { useKeybindHint } from '@/lib/keybinds/use-keybind-hint'
import { openCommandPalette } from '@/store/command-palette'
import { requestFreshSession } from '@/store/profile'
import { $toolViewMode, setToolViewMode } from '@/store/tool-view'
import { useTheme } from '@/themes'

import { CodexProfileMenu } from './CodexProfileMenu'
import { toggleAroSidebar } from './mode'
import { useCodexCompactWorkspace } from './use-codex-compact-workspace'
import { WorkspaceModeMenu } from './WorkspaceModeMenu'

const destinations = [
  { icon: House, id: 'home', path: NEW_CHAT_ROUTE },
  { icon: ChatCircle, charcoalIcon: Chats, id: 'chats', path: `${COMMAND_CENTER_ROUTE}?section=sessions` },
  { icon: Clock, id: 'scheduledTasks', path: CRON_ROUTE },
  { icon: Robot, id: 'chatBots', path: MESSAGING_ROUTE },
  { icon: PuzzlePiece, charcoalIcon: Books, id: 'skillsAndConnectors', path: CAPABILITIES_ROUTE },
  { icon: Files, id: 'artifacts', path: ARTIFACTS_ROUTE }
] as const

export function CodexNavigation() {
  const { t } = useI18n()
  useCodexCompactWorkspace()
  const { themeName } = useTheme()
  useEffect(() => {
    const toggleFullscreen = (event: KeyboardEvent) => {
      if (event.key !== 'F11' || event.repeat || !window.hermesDesktop?.windowControls.toggleFullscreen) {
        return
      }
      event.preventDefault()
      window.hermesDesktop.windowControls.toggleFullscreen()
    }

    window.addEventListener('keydown', toggleFullscreen)

    return () => window.removeEventListener('keydown', toggleFullscreen)
  }, [])
  const navigate = useNavigate()
  const { pathname } = useLocation()

  return (
    <nav aria-label={t.aroNav.appNavigation} className="aro-codex-rail">
      {destinations.map(item => {
        const IconComponent = themeName === 'charcoal' && 'charcoalIcon' in item ? item.charcoalIcon : item.icon

        const isCurrent =
          item.path === NEW_CHAT_ROUTE ? appViewForPath(pathname) === 'chat' : pathname === item.path.split('?')[0]

        return (
          <button
            aria-current={isCurrent ? 'page' : undefined}
            aria-label={t.aroNav[item.id]}
            key={item.path}
            onClick={() => {
              if (item.path === NEW_CHAT_ROUTE) {
                prepareDefaultNewSession()
                requestFreshSession()
              }
              navigateToWorkspacePage(navigate, item.path)
            }}
            type="button"
          >
            <IconComponent size={18} />
          </button>
        )
      })}
      <button
        aria-label={t.aroNav.searchCommands}
        onClick={event => openCommandPalette(event.currentTarget)}
        type="button"
      >
        <DotsThree size={18} />
      </button>
      <WorkspaceModeMenu variant="rail" />
      <button
        aria-label={t.aroNav.settings}
        className="aro-codex-rail-settings"
        onClick={() => navigate(SETTINGS_ROUTE)}
        type="button"
      >
        <GearSix size={18} />
      </button>
      <CodexProfileMenu />
    </nav>
  )
}

export function CodexWindowToolbar() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const showToolDetails = useStore($toolViewMode) === 'technical'

  const menus: { actions: { keybind?: string; label: string; run: () => void }[]; label: string }[] = [
    {
      label: t.aroNav.menuFile,
      actions: [
        {
          keybind: 'session.new',
          label: t.aroNav.newChat,
          run: () => {
            prepareDefaultNewSession()
            requestFreshSession()
            navigate(NEW_CHAT_ROUTE)
          }
        },
        { label: t.aroNav.manageProfiles, run: () => navigate(PROFILES_ROUTE) }
      ]
    },
    {
      label: t.aroNav.menuEdit,
      actions: [
        { keybind: 'nav.commandPalette', label: t.aroNav.searchCommands, run: () => openCommandPalette() },
        {
          keybind: 'keybinds.openPanel',
          label: t.aroNav.keyboardShortcuts,
          run: () => navigate(`${SETTINGS_ROUTE}?tab=keybinds`)
        }
      ]
    },
    {
      label: t.aroNav.menuView,
      actions: [
        { keybind: 'view.toggleSidebar', label: t.aroNav.toggleSidebar, run: toggleAroSidebar },
        {
          label: showToolDetails ? t.aroNav.hideToolDetails : t.aroNav.showToolDetails,
          run: () => setToolViewMode(showToolDetails ? 'product' : 'technical')
        },
        { label: t.aroNav.toggleFullScreen, run: () => window.hermesDesktop?.windowControls.toggleFullscreen?.() },
        { label: t.aroNav.appearance, run: () => navigate(`${SETTINGS_ROUTE}?tab=config:appearance`) }
      ]
    },
    {
      label: t.aroNav.menuHelp,
      actions: [
        { label: t.aroTour.replay, run: () => void showFirstSessionTour({ force: true }) },
        { label: t.aroNav.aboutAro, run: () => navigate(`${SETTINGS_ROUTE}?tab=about`) },
        { keybind: 'nav.settings', label: t.aroNav.settings, run: () => navigate(SETTINGS_ROUTE) }
      ]
    }
  ]

  return (
    <div className="aro-codex-window-toolbar" data-no-drag="">
      <Menubar.Root aria-label={t.aroNav.applicationMenu} className="flex items-center">
        <Menubar.Menu>
          <Menubar.Trigger aria-label={t.aroNav.applicationMenu} asChild>
            <button type="button">
              <List size={16} />
            </button>
          </Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content
              align="start"
              className={`z-50 ${menuSurfaceClass} ${menuMotionClass} aro-codex-toolbar-menu`}
              sideOffset={4}
            >
              {menus.map(menu => (
                <Menubar.Sub key={menu.label}>
                  <Menubar.SubTrigger
                    className={`${menuItemClass} ${menuItemFocusClass} data-[state=open]:bg-(--ui-control-active-background)`}
                  >
                    {menu.label}
                    <CaretRight className="ms-auto" size={14} />
                  </Menubar.SubTrigger>
                  <Menubar.Portal>
                    <Menubar.SubContent
                      className={`z-50 ${menuSurfaceClass} ${menuMotionClass} aro-codex-toolbar-menu`}
                      sideOffset={4}
                    >
                      {menu.actions.map(action => (
                        <Menubar.Item
                          className={`${menuItemClass} ${menuItemFocusClass}`}
                          key={action.label}
                          onSelect={action.run}
                        >
                          {action.label}
                          {action.keybind && <MenuHint actionId={action.keybind} />}
                        </Menubar.Item>
                      ))}
                    </Menubar.SubContent>
                  </Menubar.Portal>
                </Menubar.Sub>
              ))}
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      </Menubar.Root>
      <Tip label={<TipKeybindLabel actionId="view.toggleSidebar" text={t.aroNav.toggleSidebar} />} side="bottom">
        <button aria-label={t.aroNav.toggleSidebar} onClick={toggleAroSidebar} type="button">
          <SidebarSimple size={16} />
        </button>
      </Tip>
      <Tip label={t.aroNav.back} side="bottom">
        <button aria-label={t.aroNav.back} onClick={() => navigate(-1)} type="button">
          <CaretLeft size={16} />
        </button>
      </Tip>
      <Tip label={t.aroNav.forward} side="bottom">
        <button aria-label={t.aroNav.forward} onClick={() => navigate(1)} type="button">
          <CaretRight size={16} />
        </button>
      </Tip>
    </div>
  )
}

/** The live shortcut for a menu row, right-aligned and quiet; nothing when the action is unbound. */
function MenuHint({ actionId }: { actionId: string }) {
  const hint = useKeybindHint(actionId)

  return hint ? <span className="aro-menu-hint">{hint}</span> : null
}
