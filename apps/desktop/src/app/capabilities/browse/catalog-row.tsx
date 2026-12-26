import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { ConnectorLogo } from '@/components/ui/connector-logo'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { connectorIconUrl } from '@/lib/connector-tools'
import {
  BarChart3,
  Brain,
  FileText,
  Globe,
  House,
  type IconComponent,
  Mail,
  Package,
  Palette,
  Plus,
  PuzzlePiece,
  Search,
  Terminal
} from '@/lib/icons'
import { cn } from '@/lib/utils'

import type { CatalogItem, Job } from './catalog'

export const JOB_ICONS = {
  ai: Brain,
  code: Terminal,
  data: BarChart3,
  deploy: Globe,
  design: Palette,
  documents: FileText,
  life: House,
  research: Search,
  work: Mail
} satisfies Record<Job, IconComponent>

export function CatalogMark({ className, item }: { className?: string; item: CatalogItem }) {
  if (item.card) {
    const { card } = item

    return (
      <ConnectorLogo
        className={cn('size-9 shrink-0 rounded-control', className)}
        connector={{
          iconUrl: card.residency === 'local' ? undefined : connectorIconUrl(card.slug),
          name: card.slug,
          title: card.name
        }}
      />
    )
  }

  const Icon = item.kind === 'plugin' ? Package : item.job ? JOB_ICONS[item.job] : PuzzlePiece

  return (
    <span
      aria-hidden
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-control bg-(--ui-bg-quaternary) text-(--ui-text-secondary)',
        className
      )}
    >
      <Icon className="size-4" />
    </span>
  )
}

export function CatalogRow({
  children,
  item,
  onOpen,
  selected
}: {
  /** The row's one or two actions. */
  children?: ReactNode
  item: CatalogItem
  onOpen: () => void
  selected: boolean
}) {
  const { t } = useI18n()

  return (
    <li
      className={cn(
        'relative flex min-w-0 items-center gap-3 rounded-control px-2 py-2 transition-colors duration-aro-fast motion-reduce:transition-none',
        selected ? 'bg-(--ui-row-active-background)' : 'hover:bg-(--ui-row-hover-background)'
      )}
      data-catalog-item={item.key}
    >
      <CatalogMark item={item} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <button
            aria-pressed={selected}
            className="min-w-0 truncate text-start text-aro-md font-medium text-foreground outline-none after:absolute after:inset-0 after:rounded-control focus-visible:after:ring-2 focus-visible:after:ring-ring/50"
            onClick={onOpen}
            type="button"
          >
            {item.title}
          </button>
          <span className="shrink-0 text-aro-xs text-(--ui-text-tertiary)">{t.pluginsPage.kind[item.kind]}</span>
        </div>
        <p className="truncate text-aro-sm text-(--ui-text-secondary)">{item.description}</p>
      </div>
      {children ? <div className="relative z-10 flex shrink-0 items-center gap-2">{children}</div> : null}
    </li>
  )
}

export function AddButton({ busy, item, onAdd }: { busy: boolean; item: CatalogItem; onAdd: () => void }) {
  const { t } = useI18n()
  const label = busy ? t.pluginsPage.adding : t.pluginsPage.add(item.title)

  return (
    <Tip label={label}>
      <Button aria-label={label} loading={busy} onClick={onAdd} size="icon-sm" variant="ghost">
        <Plus className="size-4" />
      </Button>
    </Tip>
  )
}
