import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { ChevronRight } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { PAGE_INSET_X } from '../layout-constants'
import type { OverlayNavGroup, OverlayNavLink } from '../overlays/overlay-split-layout'

export function SettingsSubpageHeader({
  group,
  child,
  showBreadcrumb = true
}: {
  group: OverlayNavGroup
  child?: OverlayNavLink
  showBreadcrumb?: boolean
}) {
  const { t } = useI18n()

  return (
    <header className={cn('mb-4 shrink-0', PAGE_INSET_X)} data-slot="settings-heading">
      {/* The settings sidebar already says "Settings"; only a subpage gets a
          way back to its group, so the page shows one heading, not three. */}
      {showBreadcrumb && child && (
        <nav
          aria-label={t.commandCenter.settings}
          className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-aro-sm text-(--ui-text-secondary)"
        >
          <Button onClick={group.onSelect} size="inline" variant="text">
            {group.label}
          </Button>
          <ChevronRight aria-hidden className="size-3 shrink-0" />
        </nav>
      )}
      <h2 className="text-2xl leading-tight font-semibold tracking-tight text-pretty wrap-anywhere text-foreground">
        {child?.label ?? group.label}
      </h2>
    </header>
  )
}
