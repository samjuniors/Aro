import { describe, expect, it } from 'vitest'

import { pickLimitNotice } from './limit-notice'

const NOW = Date.parse('2026-12-19T00:00:00Z')
const inDays = (d: number) => new Date(NOW + d * 86_400_000).toISOString()

describe('pickLimitNotice', () => {
  it('warns when the week is used faster than it passes', () => {
    // 65% used with 6 of 7 days still to go.
    const n = pickLimitNotice([{ label: 'Current week', used_percent: 65, reset_at: inDays(6) }], NOW)

    expect(n).toMatchObject({ kind: 'pace', scope: 'week', used: 65 })
  })

  it('stays quiet when usage keeps pace with time', () => {
    expect(pickLimitNotice([{ label: 'Current week', used_percent: 60, reset_at: inDays(2) }], NOW)).toBeNull()
    expect(pickLimitNotice([{ label: 'Current week', used_percent: 30, reset_at: inDays(6) }], NOW)).toBeNull()
  })

  it('says near at 90% even without a reset time, and picks the fullest window', () => {
    const n = pickLimitNotice(
      [
        { label: 'Current week', used_percent: 65, reset_at: inDays(6) },
        { label: 'Current session', used_percent: 93, reset_at: null }
      ],
      NOW
    )

    expect(n).toMatchObject({ kind: 'near', scope: 'session', used: 93, resetAt: null })
  })

  it('ignores missing and junk data', () => {
    expect(pickLimitNotice(undefined)).toBeNull()
    expect(pickLimitNotice([{ label: 'Weekly', used_percent: null, reset_at: 'nope' }], NOW)).toBeNull()
  })
})
