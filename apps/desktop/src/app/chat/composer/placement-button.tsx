import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { ExternalLink, iconSize, PanelBottom } from '@/lib/icons'

import { GHOST_ICON_BTN } from './control-classes'

interface ComposerPlacementButtonProps {
  floating: boolean
  onToggle: () => void
}

export function ComposerPlacementButton({ floating, onToggle }: ComposerPlacementButtonProps) {
  const { t } = useI18n()
  const label = floating ? t.composer.dockComposer : t.composer.floatComposer
  const Icon = floating ? PanelBottom : ExternalLink

  return (
    <Tip label={label} placement="control">
      <Button
        aria-label={label}
        className={GHOST_ICON_BTN}
        onClick={onToggle}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Icon aria-hidden className={iconSize.sm} />
      </Button>
    </Tip>
  )
}
