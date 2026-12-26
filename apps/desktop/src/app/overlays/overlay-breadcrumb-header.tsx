import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { ChevronRight } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { PAGE_INSET_X } from '../layout-constants'

import type { OverlayNavGroup, OverlayNavLink } from './overlay-split-layout'

interface OverlayBreadcrumbHeaderProps {
  child?: OverlayNavLink
  group: OverlayNavGroup
  rootLabel: string
  trailing?: ReactNode
}

export function OverlayBreadcrumbHeader({ child, group, rootLabel, trailing }: OverlayBreadcrumbHeaderProps) {
  return (
    <div className={cn('mb-3 flex shrink-0 items-start justify-between gap-3', PAGE_INSET_X)}>
      <header className="min-w-0">
        <nav
          aria-label={rootLabel}
          className="mb-1 flex min-w-0 flex-wrap items-center gap-1.5 text-aro-sm text-(--ui-text-secondary)"
        >
          <span>{rootLabel}</span>
          {child && (
            <>
              <ChevronRight aria-hidden className="size-3 shrink-0" />
              <Button onClick={group.onSelect} size="inline" variant="text">
                {group.label}
              </Button>
            </>
          )}
        </nav>
        <h2 className="text-aro-xl font-semibold wrap-anywhere text-foreground">{child?.label ?? group.label}</h2>
      </header>
      {trailing && <div className="flex shrink-0 items-center">{trailing}</div>}
    </div>
  )
}
