/** Picks the account limit worth a notice above the composer, from
 *  `session.usage` → `account_windows` (provider quota windows). */

export interface AccountWindow {
  label: string
  used_percent: null | number
  reset_at: null | string
}

export interface LimitNotice {
  kind: 'near' | 'pace'
  scope: 'session' | 'week' | 'other'
  used: number
  resetAt: Date | null
  /** Identifies this window+period, so a dismissal lasts until the limit resets. */
  key: string
}

const HOUR = 3_600_000

function scopeOf(label: string): LimitNotice['scope'] {
  const l = label.toLowerCase()

  return l.includes('week') ? 'week' : l.includes('session') || l.includes('hour') ? 'session' : 'other'
}

const WINDOW_MS = { session: 5 * HOUR, week: 7 * 24 * HOUR } as const

/** Near: 90%+ used. Pace: 50%+ used and at least 10 points ahead of the time
 *  already gone in the window. Otherwise nothing. */
export function pickLimitNotice(windows: AccountWindow[] | null | undefined, now = Date.now()): LimitNotice | null {
  let best: LimitNotice | null = null

  for (const w of windows ?? []) {
    const used = w.used_percent

    if (typeof used !== 'number' || used < 50) {
      continue
    }

    const scope = scopeOf(w.label)
    const resetAt = w.reset_at ? new Date(w.reset_at) : null
    const valid = resetAt && !Number.isNaN(resetAt.getTime()) ? resetAt : null
    let kind: LimitNotice['kind'] | null = used >= 90 ? 'near' : null

    if (!kind && valid && scope !== 'other') {
      const elapsed = 1 - (valid.getTime() - now) / WINDOW_MS[scope]

      kind = used / 100 > elapsed + 0.1 ? 'pace' : null
    }

    if (kind && (!best || used > best.used)) {
      best = { kind, scope, used: Math.round(used), resetAt: valid, key: `${w.label}|${w.reset_at ?? ''}` }
    }
  }

  return best
}
