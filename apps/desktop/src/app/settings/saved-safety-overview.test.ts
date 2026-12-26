import { describe, expect, it } from 'vitest'

import { summarizeSavedAroSafety } from './saved-safety-overview'

describe('OLYQA saved safety overview', () => {
  it('distinguishes missing configuration from a deliberately disabled preference', () => {
    const missing = summarizeSavedAroSafety({})
    expect(missing.map(item => item.value)).toEqual([
      'Not specified in this profile',
      'Not specified in this profile',
      'Not specified in this profile'
    ])

    const disabled = summarizeSavedAroSafety({
      approvals: { mode: 'off' },
      security: { redact_secrets: false },
      checkpoints: { enabled: false }
    })

    expect(disabled.map(item => item.value)).toEqual([
      'Approval prompts configured off',
      'Configured off',
      'Configured off'
    ])
  })

  it('shows the exact saved mode without assuming a runtime policy', () => {
    const manual = summarizeSavedAroSafety({ approvals: { mode: 'manual' } })
    expect(manual[0].value).toBe('Manual confirmation configured')
    const smart = summarizeSavedAroSafety({ approvals: { mode: 'smart' } })
    expect(smart[0].value).toBe('Smart approvals configured')
    const acceptEdits = summarizeSavedAroSafety({ approvals: { mode: 'accept_edits' } })
    expect(acceptEdits[0].value).toBe('Accept edits configured')
    const plan = summarizeSavedAroSafety({ approvals: { mode: 'plan' } })
    expect(plan[0].value).toBe('Plan mode configured')
    const unknown = summarizeSavedAroSafety({ approvals: { mode: 'unknown' } })
    expect(unknown[0].value).toBe('Not specified in this profile')
  })

  it('does not serialize or expose tool allowlists or credentials', () => {
    const secret = 'very-secret-sentinel'

    const rows = summarizeSavedAroSafety({
      approvals: { mode: 'manual' },
      command_allowlist: [secret],
      providers: { custom: { api_key: secret } },
      checkpoints: { enabled: true }
    })

    expect(JSON.stringify(rows)).not.toContain(secret)
    expect(rows).toHaveLength(3)
  })
})
