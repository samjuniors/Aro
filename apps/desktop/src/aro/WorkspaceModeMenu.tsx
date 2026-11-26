import { useStore } from '@nanostores/react'
import { IconRobot, IconSwitchHorizontal } from '@tabler/icons-react'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'

import { IconChevronDown, IconFolder } from './Icons'
import { $aroProductMode, setAroProductMode } from './mode'

const workspaceLabels = { code: 'Aro', bots: 'Aro Bots' }

export function WorkspaceModeMenu({ variant }: { variant: 'rail' | 'sidebar' | 'titlebar' }) {
  const { t } = useI18n()
  const mode = useStore($aroProductMode)
  const label = `Switch workspace mode (${workspaceLabels[mode]})`
  const ModeIcon = mode === 'bots' ? IconRobot : IconSwitchHorizontal

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={label}
          className={variant === 'rail' ? undefined : 'flex min-h-7 cursor-pointer items-center gap-1.5 rounded-control px-2 text-aro-ink hover:bg-aro-hover focus-visible:outline-2 focus-visible:outline-aro-iris'}
          type="button"
        >
          {variant === 'sidebar' ? (
            <>
              <span className="aro-codex-brand text-aro-md font-medium">Aro</span> {/* i18n-allow: brand */}
              <IconChevronDown aria-hidden className="shrink-0 text-aro-ink-3" size={12} />
            </>
          ) : <ModeIcon aria-hidden size={18} stroke={1.6} />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-40" side={variant === 'rail' ? 'right' : 'bottom'} sideOffset={6}>
        <DropdownMenuLabel>{t.aroUi.workspace}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mode}>
          <DropdownMenuRadioItem onSelect={() => setAroProductMode('code')} value="code">
            <IconFolder aria-hidden size={16} />
            Aro
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem onSelect={() => setAroProductMode('bots')} value="bots">
            <IconRobot aria-hidden size={16} stroke={1.6} />
            Aro Bots
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
