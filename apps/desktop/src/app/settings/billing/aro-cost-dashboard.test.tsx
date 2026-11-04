import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { $aroBudgetLimits, resetAroBudgetLimits, setAroBudgetLimits } from '@/aro/cost-hud'
import { $currentUsage } from '@/store/session'

import { AroCostDashboard } from './aro-cost-dashboard'

describe('AroCostDashboard', () => {
  beforeEach(() => {
    resetAroBudgetLimits()
    $currentUsage.set({
      calls: 5,
      input: 12000,
      output: 3400,
      total: 15400,
      cost_usd: 0.045,
      cache_hit_pct: 82.5,
    })
  })

  afterEach(() => {
    cleanup()
    resetAroBudgetLimits()
  })

  it('renders the Aro cost analytics dashboard and forensics metrics', () => {
    render(<AroCostDashboard />)

    expect(screen.getByText('Aro Token & Cost Forensics (BYOK & Local)')).toBeTruthy()
    expect(screen.getByText('Direct Provider Mode')).toBeTruthy()
    expect(screen.getByText('Estimated Spend')).toBeTruthy()
    expect(screen.getByText('$0.04')).toBeTruthy()
    expect(screen.getByText('Total Tokens')).toBeTruthy()
    expect(screen.getByText('15.4k')).toBeTruthy()
    expect(screen.getByText('12.0k / 3.4k')).toBeTruthy()
    expect(screen.getByText('82.5%')).toBeTruthy()
  })

  it('updates soft and hard budget limits interactively', () => {
    render(<AroCostDashboard />)

    const inputs = screen.getAllByRole('spinbutton')
    const softInput = inputs[0] as HTMLInputElement
    const hardInput = inputs[1] as HTMLInputElement

    expect(softInput.value).toBe('2')
    expect(hardInput.value).toBe('5')

    fireEvent.change(softInput, { target: { value: '3.5' } })
    fireEvent.blur(softInput)

    expect($aroBudgetLimits.get().softLimitUsd).toBe(3.5)

    fireEvent.change(hardInput, { target: { value: '8.0' } })
    fireEvent.blur(hardInput)

    expect($aroBudgetLimits.get().hardLimitUsd).toBe(8.0)

    fireEvent.click(screen.getByRole('button', { name: 'Reset Defaults' }))
    expect($aroBudgetLimits.get().softLimitUsd).toBe(2.0)
    expect($aroBudgetLimits.get().hardLimitUsd).toBe(5.0)
  })
})
