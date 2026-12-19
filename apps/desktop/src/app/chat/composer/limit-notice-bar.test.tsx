import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { HermesGateway } from '@/hermes'

import { LimitNoticeBar } from './limit-notice-bar'

describe('LimitNoticeBar', () => {
  it('shows the provider limit from session.usage and hides it once dismissed', async () => {
    const calls: unknown[] = []
    const reset = new Date(Date.now() + 6 * 86_400_000).toISOString()

    const gateway = {
      request: async (method: string, params: unknown) => {
        calls.push([method, params])

        return { account_windows: [{ label: 'Current week', used_percent: 65, reset_at: reset }] }
      }
    } as unknown as HermesGateway

    render(<LimitNoticeBar gateway={gateway} sessionId="s1" />)

    expect(await screen.findByText('On pace to hit your weekly limit early')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('65% used · Resets ')
    expect(calls).toEqual([['session.usage', { session_id: 's1' }]])

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
