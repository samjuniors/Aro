import { useStore } from '@nanostores/react'

import { useSessionView } from '@/app/chat/session-view'
import { useWorkspaceSection } from '@/app/chat/work-chips'
import { formatCostUsd } from '@/aro/cost-hud'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { LiveDuration } from '@/lib/statusbar'
import { $currentUsage, $gatewayState } from '@/store/session'
import { $attentionSessionIds } from '@/store/session-states'
import { $toolViewMode, setToolViewMode } from '@/store/tool-view'

/** One quiet line above the composer: what the task is doing, what it cost, and the panes to check it with. */
export function WorkStrip() {
  const { t } = useI18n()
  const c = t.aroWorkStrip
  const view = useSessionView()
  const busy = useStore(view.$busy)
  const empty = useStore(view.$messagesEmpty)
  const storedId = useStore(view.$storedId)
  const since = useStore(view.$turnStartedAt)
  const attention = useStore($attentionSessionIds)
  const online = useStore($gatewayState) === 'open'
  const cost = useStore($currentUsage).cost_usd
  const technical = useStore($toolViewMode) === 'technical'
  const { active, select } = useWorkspaceSection()

  // The side panel and the usage atom both follow the primary task, so tiles carry no strip.
  if (view.kind !== 'primary' || (empty && !busy)) {
    return null
  }

  const state = !online ? 'offline' : storedId && attention.includes(storedId) ? 'waiting' : busy ? 'working' : 'ready'

  return (
    <div className="aro-work-strip" data-aro-work-strip="">
      <span className="aro-work-strip-state" data-state={state} role="status">
        <i aria-hidden="true" />
        {c[state]}
      </span>
      {typeof cost === 'number' && (
        <span aria-label={c.cost} className="tabular-nums">
          {formatCostUsd(cost)}
        </span>
      )}
      {busy && since ? (
        <span className="tabular-nums">
          <LiveDuration since={since} />
        </span>
      ) : null}
      <span className="aro-work-strip-actions">
        <button aria-pressed={active === 'changes'} onClick={() => select('changes')} type="button">
          {c.review}
        </button>
        <Tip label={technical ? t.aroNav.hideToolDetails : t.aroNav.showToolDetails}>
          <button
            aria-pressed={technical}
            onClick={() => setToolViewMode(technical ? 'product' : 'technical')}
            type="button"
          >
            {c.audit}
          </button>
        </Tip>
        <button aria-pressed={active === 'plan'} onClick={() => select('plan')} type="button">
          {t.aroSummary.plan}
        </button>
        <button aria-pressed={active === 'context'} onClick={() => select('context')} type="button">
          {c.details}
        </button>
      </span>
    </div>
  )
}
