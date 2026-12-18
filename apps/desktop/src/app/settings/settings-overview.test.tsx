import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { TRANSLATIONS } from '@/i18n'
import { $approvalModes } from '@/store/approval-mode'
import { $activeGatewayProfile } from '@/store/profile'
import { $currentModel, $currentProvider } from '@/store/session'

import { SettingsOverview } from './settings-overview'

afterEach(() => {
  cleanup()
  $approvalModes.set({})
  $currentModel.set('')
  $currentProvider.set('')
})

describe('SettingsOverview setup summary', () => {
  it('shows the live model and the synced permission mode', () => {
    $activeGatewayProfile.set('work')
    $currentModel.set('claude-sonnet')
    $currentProvider.set('anthropic')
    $approvalModes.set({ work: 'plan' })
    render(<SettingsOverview onOpen={() => undefined} />)

    expect(screen.getByText('claude-sonnet · anthropic')).toBeTruthy()
    expect(screen.getByText(TRANSLATIONS.en.aroApproval.planLabel)).toBeTruthy()
  })

  it('says so instead of guessing when nothing is known yet', () => {
    $activeGatewayProfile.set('work')
    render(<SettingsOverview onOpen={() => undefined} />)

    expect(screen.getByText('No model chosen yet')).toBeTruthy()
    expect(screen.getByText('Not loaded yet')).toBeTruthy()
  })
})
