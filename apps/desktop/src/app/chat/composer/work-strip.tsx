import { useStore } from '@nanostores/react'
import { useEffect, useState } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { useWorkspaceSection } from '@/app/chat/work-chips'
import { formatCostUsd } from '@/aro/cost-hud'
import { IconChevronRight } from '@/aro/Icons'
import { type WorkMode, workMode } from '@/components/assistant-ui/tool/activity'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { LiveDuration } from '@/lib/statusbar'
import { useSessionSlice, useStoreSelector } from '@/lib/use-session-slice'
import { $statusItemsBySession } from '@/store/composer-status'
import { $currentUsage, $gatewayState } from '@/store/session'
import { $attentionSessionIds } from '@/store/session-states'
import { $toolViewMode, setToolViewMode } from '@/store/tool-view'

import { PrChecksChip } from './pr-checks-chip'

const MOOD_MS = 8_000

/** Four dots that move differently for each kind of work, and what it is in a word or two. Decoration: the status
 *  text beside it stays "Working", so a screen reader is not told about every step. */
function WorkMood() {
  const { t } = useI18n()
  const c = t.aroWorkStrip
  const mode: WorkMode = useStoreSelector(useSessionView().$messages, workMode)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setIndex(value => value + 1), MOOD_MS)

    return () => clearInterval(timer)
  }, [])

  return (
    <span aria-hidden="true" className="aro-work-mood" data-mode={mode}>
      <span className="aro-work-dots">
        <i />
        <i />
        <i />
        <i />
      </span>
      {mode === 'thinking' ? c.moods[index % c.moods.length] : c.activity[mode]}…
    </span>
  )
}

/** One quiet line above the composer: what the task is doing, what it cost, and the panes to check it with. */
export function WorkStrip() {
  const { t } = useI18n()
  const c = t.aroWorkStrip
  const view = useSessionView()
  const busy = useStore(view.$busy)
  const cwd = useStore(view.$cwd)
  const empty = useStore(view.$messagesEmpty)
  const storedId = useStore(view.$storedId)
  const since = useStore(view.$turnStartedAt)
  const attention = useStore($attentionSessionIds)
  const online = useStore($gatewayState) === 'open'
  const cost = useStore($currentUsage).cost_usd
  const technical = useStore($toolViewMode) === 'technical'
  const { active, select } = useWorkspaceSection()

  const running = useSessionSlice($statusItemsBySession, useStore(view.$runtimeId)).filter(
    item => item.state === 'running' && (item.type === 'subagent' || item.type === 'background')
  )

  const tasksPane = running.some(item => item.type === 'subagent') ? 'fleet' : 'terminal'

  // The side panel and the usage atom both follow the primary task, so tiles carry no strip.
  if (view.kind !== 'primary' || (empty && !busy)) {
    return null
  }

  const state = !online ? 'offline' : storedId && attention.includes(storedId) ? 'waiting' : busy ? 'working' : 'ready'

  return (
    <div className="aro-work-strip" data-aro-work-strip="">
      <span className="aro-work-strip-state" data-state={state} role="status">
        {state !== 'working' && <i aria-hidden="true" />}
        <span className={state === 'working' ? 'sr-only' : undefined}>{c[state]}</span>
      </span>
      {state === 'working' && <WorkMood />}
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
      {running.length > 0 && (
        <button
          aria-pressed={active === tasksPane}
          className="aro-work-tasks"
          onClick={() => select(tasksPane)}
          type="button"
        >
          {c.runningTasks(running.length)}
          <IconChevronRight size={12} />
        </button>
      )}
      <PrChecksChip busy={busy} cwd={cwd} />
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
