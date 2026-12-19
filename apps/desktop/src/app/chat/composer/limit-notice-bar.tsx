import { useEffect, useState } from 'react'

import { IconClock, IconX } from '@/aro/Icons'
import type { HermesGateway } from '@/hermes'
import { useI18n } from '@/i18n'
import { readKey, writeKey } from '@/lib/storage'

import { type AccountWindow, type LimitNotice, pickLimitNotice } from './limit-notice'

const DISMISSED_KEY = 'aro.limitNotice.dismissed'
// The provider usage call is a network fetch on the backend; once per 5 minutes is plenty.
const MIN_GAP_MS = 5 * 60_000
// Limits are per account, not per chat, so one timestamp and one last answer for every composer.
let lastFetchAt = 0
let lastNotice: LimitNotice | null = null

const resetFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
})

/** "On pace to hit your weekly limit early · 65% used · Resets Fri, Dec 25, 4:30 AM"
 *  above the composer, from the provider's account windows. Re-checked when a
 *  turn ends; dismissing hides it until that limit resets. */
export function LimitNoticeBar({
  busy,
  gateway,
  sessionId
}: {
  busy?: boolean
  gateway?: HermesGateway | null
  sessionId?: string | null
}) {
  const { t } = useI18n()
  const c = t.aroLimitNotice
  const [notice, setNotice] = useState<LimitNotice | null>(lastNotice)
  const [dismissed, setDismissed] = useState(() => readKey(DISMISSED_KEY))

  useEffect(() => {
    if (!gateway || !sessionId || busy || Date.now() - lastFetchAt < MIN_GAP_MS) {
      setNotice(lastNotice)

      return
    }

    lastFetchAt = Date.now()
    let cancelled = false

    gateway
      .request<{ account_windows?: AccountWindow[] }>('session.usage', { session_id: sessionId })
      .then(usage => {
        // Kept even when this composer moved on, so the throttle never hides a fresh answer.
        lastNotice = pickLimitNotice(usage?.account_windows)

        if (!cancelled) {
          setNotice(lastNotice)
        }
      })
      .catch(() => {
        lastFetchAt = 0
      })

    return () => {
      cancelled = true
    }
  }, [busy, gateway, sessionId])

  if (!notice || notice.key === dismissed) {
    return null
  }

  const title = notice.kind === 'near' ? c.near[notice.scope] : c.pace[notice.scope]

  return (
    <div
      className="mx-auto mb-2 flex w-full items-center gap-2 rounded-panel border border-aro-line-soft bg-aro-raise px-3 py-2 text-aro-sm"
      data-slot="limit-notice"
      role="status"
    >
      <IconClock className="shrink-0 text-aro-ink-3" size={15} />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium text-aro-ink">{title}</span>
        <span className="text-aro-ink-3">
          {' '}
          {c.used(notice.used)}
          {notice.resetAt ? ` · ${c.resets(resetFormat.format(notice.resetAt))}` : ''}
        </span>
      </span>
      <button
        aria-label={c.dismiss}
        className="shrink-0 rounded-control p-1 text-aro-ink-3 hover:bg-aro-hover hover:text-aro-ink"
        onClick={() => {
          writeKey(DISMISSED_KEY, notice.key)
          setDismissed(notice.key)
        }}
        type="button"
      >
        <IconX size={13} />
      </button>
    </div>
  )
}
