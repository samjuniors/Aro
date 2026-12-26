import { type ReactNode, useState } from 'react'

import { Codicon } from '@/components/ui/codicon'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'

const SHOWN = 3

export interface SummaryRow {
  detail?: ReactNode
  icon: string
  id: string
  label: string
  meta?: ReactNode
  onOpen?: () => void
}

interface SummarySectionProps {
  action?: { icon: string; label: string; onSelect: () => void }
  /** Real total when `rows` is a capped list. */
  count?: number
  rows: readonly SummaryRow[]
  title: string
}

/** One summary section: a heading that folds, its count, and the first few rows. Nothing to show, nothing drawn. */
export function SummarySection({ action, count, rows, title }: SummarySectionProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(true)
  const [all, setAll] = useState(false)

  if (!rows.length) {
    return null
  }

  return (
    <div className="aro-summary-section">
      <div className="aro-summary-section-heading">
        <button
          aria-expanded={open}
          className="aro-summary-section-title"
          onClick={() => setOpen(value => !value)}
          type="button"
        >
          {title}
          <Codicon className={open ? '' : '-rotate-90'} name="chevron-down" />
        </button>
        <span className="aro-summary-count">{(count ?? rows.length).toLocaleString()}</span>
        {action && (
          <Tip label={action.label}>
            <button aria-label={action.label} className="aro-summary-icon" onClick={action.onSelect} type="button">
              <Codicon name={action.icon} />
            </button>
          </Tip>
        )}
      </div>
      <div className="aro-summary-disclosure" data-open={open} inert={!open}>
        <div>
          {(all ? rows : rows.slice(0, SHOWN)).map(row => (
            <SummarySectionRow key={row.id} row={row} />
          ))}
          {rows.length > SHOWN && (
            <button
              aria-expanded={all}
              className="aro-summary-row aro-summary-muted"
              onClick={() => setAll(value => !value)}
              type="button"
            >
              {all ? t.aroSidebar.showLess : t.aroSidebar.showMore(rows.length - SHOWN)}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** A row opens its item; one with a `detail` unfolds it in place instead. */
function SummarySectionRow({ row }: { row: SummaryRow }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Tip label={row.label}>
        <button
          aria-expanded={row.detail ? open : undefined}
          className="aro-summary-row"
          onClick={row.detail ? () => setOpen(value => !value) : row.onOpen}
          type="button"
        >
          <Codicon name={row.icon} />
          <span className="aro-summary-label">{row.label}</span>
          {row.meta && <span className="aro-summary-meta">{row.meta}</span>}
        </button>
      </Tip>
      {row.detail && open && <div className="aro-summary-detail">{row.detail}</div>}
    </>
  )
}
