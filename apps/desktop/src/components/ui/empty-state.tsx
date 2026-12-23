import type { ReactNode } from 'react'

import { Codicon } from '@/components/ui/codicon'
import { cn } from '@/lib/utils'

// The one centered empty state: optional icon, title, description, optional action.
// `PanelEmpty` (overlays/panel) is this with an icon. The file tree's inline error
// state is its own deliberately distinct treatment.
export function EmptyState({
  action,
  className,
  description,
  icon,
  title
}: {
  action?: ReactNode
  className?: string
  description?: ReactNode
  /** Codicon name. */
  icon?: string
  title?: ReactNode
}) {
  return (
    <div className={cn('grid min-h-48 place-items-center p-6 text-center', className)}>
      <div className="flex max-w-sm flex-col items-center">
        {icon && <Codicon className="mb-3 text-(--ui-text-tertiary)" name={icon} size="1.5rem" />}
        {title && <div className="text-aro-md font-medium text-foreground">{title}</div>}
        {description && <div className="mt-1 text-aro-sm text-pretty text-muted-foreground">{description}</div>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  )
}
