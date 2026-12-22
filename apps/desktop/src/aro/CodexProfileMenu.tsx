import { useStore } from '@nanostores/react'
import {
  IconCoin,
  IconHelpCircle,
  IconKeyboard,
  IconPlugConnected,
  IconSettings
} from '@tabler/icons-react'
import { useNavigate } from 'react-router'

import { ProfileSwitcher } from '@/app/chat/sidebar/profile-dropdown-switcher'
import { SETTINGS_ROUTE } from '@/app/routes'
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { openExternalLink } from '@/lib/external-link'
import { providerDisplayName } from '@/lib/model-status-label'
import { $activeGatewayProfile, $profiles, profileLabel } from '@/store/profile'
import { $currentProvider } from '@/store/session'

const ARO_HELP_URL = 'https://github.com/samjuniors/OLYQA/issues'

export function CodexProfileMenu({ variant = 'rail' }: { variant?: 'rail' | 'card' }) {
  const { t } = useI18n()

  const navigate = useNavigate()
  const profile = useStore($activeGatewayProfile) || 'default'
  const profiles = useStore($profiles)
  const label = profileLabel(profiles.find(item => item.name === profile) ?? { name: profile })
  const provider = useStore($currentProvider)
  const providerName = provider && !['auto', 'unknown'].includes(provider) ? providerDisplayName(provider) : ''

  return (
    <ProfileSwitcher
      className="contents"
      menuClassName="aro-codex-profile-menu"
      menuFooter={
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=billing`)}>
            <IconCoin className="mr-2 shrink-0" size={15} stroke={1.6} />
            Usage and billing
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate(SETTINGS_ROUTE)}>
            <IconSettings className="mr-2 shrink-0" size={15} stroke={1.6} />
            Settings
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=keybinds`)}>
            <IconKeyboard className="mr-2 shrink-0" size={15} stroke={1.6} />
            Keyboard shortcuts
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=about`)}>
            <IconHelpCircle className="mr-2 shrink-0" size={15} stroke={1.6} />
            About OLYQA
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openExternalLink(ARO_HELP_URL)}>
            <IconHelpCircle className="mr-2 shrink-0" size={15} stroke={1.6} />
            {t.aroUi.accountHelp}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {/* OLYQA has no account of its own, so there is no sign-out: each model provider is connected or removed in Settings. */}
          <DropdownMenuItem onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=providers`)}>
            <IconPlugConnected className="mr-2 shrink-0" size={15} stroke={1.6} />
            {t.aroUi.accountProviders}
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
              <small>{providerName ? t.aroUi.accountUsing(providerName) : t.aroUi.aroProfile}</small>
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
        </>
      }
      menuSide={variant === 'card' ? 'top' : 'right'}
      trigger={
        <button
          aria-label={`Open profile menu: ${label}`}
          className={variant === 'card' ? 'aro-user-avatar' : 'aro-codex-rail-profile'}
          type="button"
        >
          {variant === 'card' ? label.slice(0, 1).toUpperCase() : label.slice(0, 2).toUpperCase()}
        </button>
      }
    />
  )
}
