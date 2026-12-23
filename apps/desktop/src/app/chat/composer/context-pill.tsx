import { useContextBreakdown } from '@/app/shell/hooks/use-context-breakdown'
import { Ring } from '@/aro/ui'
import { Tip } from '@/components/ui/tooltip'
import type { HermesGateway } from '@/hermes'
import { useI18n } from '@/i18n'

export function ContextPill({
  busy,
  gateway,
  sessionId
}: {
  busy?: boolean
  gateway?: HermesGateway | null
  sessionId?: string | null
}) {
  const fallbackRequest = async <T = unknown>() => undefined as unknown as T

  const { breakdown } = useContextBreakdown({
    busy: Boolean(busy),
    enabled: Boolean(sessionId && gateway),
    requestGateway: gateway ? (method, params) => gateway.request(method, params) : fallbackRequest,
    sessionId: sessionId ?? null
  })

  const { t } = useI18n()

  // Nothing to show until the backend reports a breakdown for this task.
  if (!breakdown) {
    return null
  }

  const percent = breakdown.context_percent ?? 0
  const used = breakdown.context_used ? Math.round(breakdown.context_used / 1000) : 0
  const max = breakdown.context_max ? Math.round(breakdown.context_max / 1000) : 0
  const tipLabel = t.aroSummary.contextUsed(used, max, percent)

  return (
    <Tip label={tipLabel}>
      <div
        aria-label={tipLabel}
        className="hidden cursor-default items-center gap-1 rounded-control px-1.5 py-0.5 text-aro-xs text-aro-ink-4 transition-colors hover:bg-aro-hover hover:text-aro-ink-2 sm:flex"
        data-aro-context-ring=""
        role="img"
      >
        <Ring
          size={16}
          stroke={2.2}
          tone={percent >= 80 ? 'var(--aro-amber)' : 'var(--aro-ink-3)'}
          value={percent}
        />
        <span className="tabular-nums">{percent}%</span>
      </div>
    </Tip>
  )
}
