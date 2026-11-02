import { useStore } from '@nanostores/react'
import { useNavigate } from 'react-router'

import { ProfileSwitcher } from '@/app/chat/sidebar/profile-dropdown-switcher'
import { SETTINGS_ROUTE } from '@/app/routes'
import { Codicon } from '@/components/ui/codicon'
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { $activeGatewayProfile, $profiles, profileLabel } from '@/store/profile'

export function CodexProfileMenu() {
  const navigate = useNavigate()
  const profile = useStore($activeGatewayProfile) || 'default'
  const profiles = useStore($profiles)
  const label = profileLabel(profiles.find(item => item.name === profile) ?? { name: profile })

  return (
    <ProfileSwitcher
      className="contents"
      menuClassName="aro-codex-profile-menu"
      menuFooter={
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=billing`)}>
            <Codicon name="dashboard" />
            Usage and billing
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate(SETTINGS_ROUTE)}>
            <Codicon name="settings-gear" />
            Settings
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=keybinds`)}>
            <Codicon name="keyboard" />
            Keyboard shortcuts
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=about`)}>
            <Codicon name="question" />
            About Aro
          </DropdownMenuItem>
        </>
      }
      menuHeader={
        <>
          <DropdownMenuLabel className="aro-codex-profile-identity">
            <span aria-hidden className="aro-codex-profile-avatar">
              {label.slice(0, 2).toUpperCase()}
            </span>
            <span>
              {label}
              <small>Aro profile</small>
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
        </>
      }
      menuSide="right"
      trigger={
        <button
          aria-label={`Open profile menu: ${label}`}
          className="aro-codex-rail-profile"
          title={label}
          type="button"
        >
          {label.slice(0, 2).toUpperCase()}
        </button>
      }
    />
  )
}
