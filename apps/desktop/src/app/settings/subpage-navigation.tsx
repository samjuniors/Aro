import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { ChevronRight } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { PAGE_INSET_X } from '../layout-constants'
import type { OverlayNavGroup, OverlayNavLink } from '../overlays/overlay-split-layout'

export function SettingsSubpageHeader({ group, child }: { group: OverlayNavGroup; child?: OverlayNavLink }) {
  const { t } = useI18n()

  return (
    <header className={cn('mb-4 shrink-0', PAGE_INSET_X)} data-slot="settings-heading">
      <nav
        aria-label={t.commandCenter.settings}
        className="mb-1 flex items-center gap-1.5 text-xs text-(--ui-text-tertiary)"
      >
        <span>{t.commandCenter.settings}</span>
        {child && (
          <>
            <ChevronRight aria-hidden className="size-3 shrink-0" />
            <Button onClick={group.onSelect} size="inline" variant="text">
              {group.label}
            </Button>
          </>
        )}
      </nav>
      <h2 className="text-2xl leading-tight font-semibold tracking-tight text-foreground">
        {child?.label ?? group.label}
      </h2>
    </header>
  )
}
