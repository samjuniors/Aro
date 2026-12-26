import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { openConnectorsAdmin } from '@/app/capabilities/connectors/data/portal'
import { BillingBanner } from '@/components/billing-banner'
import { openExternalLink } from '@/lib/external-link'
import {
  $billingBlock,
  $billingSettingsRequest,
  $billingSettingsTargetView,
  clearBillingBlock,
  runBillingRecovery,
  setBillingBlock
} from '@/store/billing-block'
import { $currentModel, $currentProvider, $currentUsage } from '@/store/session'

import {
  ARO_LIVE_PAYMENTS_ENABLED,
  createFreeBetaBillingAdapter,
  DEFAULT_ARO_FREE_BETA_ENTITLEMENT
} from './aro-billing-contract'

import { BillingSettings } from './index'

const apiMocks = vi.hoisted(() => ({
  fetchBillingState: vi.fn(),
  fetchSubscriptionState: vi.fn()
}))

vi.mock('@/lib/external-link', () => ({ openExternalLink: vi.fn() }))

vi.mock('./api', () => ({
  BillingApiProvider: ({ children }: { children: ReactNode }) => children,
  useBillingApi: () => ({
    charge: vi.fn(),
    chargeStatus: vi.fn(),
    fetchBillingState: apiMocks.fetchBillingState,
    fetchSubscriptionState: apiMocks.fetchSubscriptionState,
    previewSubscriptionChange: vi.fn(),
    resumeSubscription: vi.fn(),
    scheduleSubscriptionChange: vi.fn(),
    stepUp: vi.fn(),
    updateAutoReload: vi.fn()
  })
}))

function renderBilling(initialEntries: string[] = ['/settings?tab=billing'], onOpenProviders?: () => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <QueryClientProvider client={client}>
        <BillingSettings onOpenProviders={onOpenProviders} />
      </QueryClientProvider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  $currentProvider.set('openai')
  $currentModel.set('gpt-5')
  $currentUsage.set({
    calls: 2,
    input: 2000,
    output: 500,
    total: 2500,
    cost_usd: 0.02,
    cache_hit_pct: 50
  })
  clearBillingBlock()
  $billingSettingsRequest.set(0)
  $billingSettingsTargetView.set('overview')
  vi.clearAllMocks()
})

afterEach(() => {
  cleanup()
  $currentProvider.set('')
  $currentModel.set('')
  clearBillingBlock()
  delete (window as unknown as { hermesDesktop?: unknown }).hermesDesktop
})

describe('OLYQA Free Beta Plan & BYOK Billing Isolation', () => {
  it('renders OLYQA Free Beta, Usage & Costs, and Provider Billing links on the plan page without calling Nous billing APIs', () => {
    const onOpenProviders = vi.fn()
    renderBilling(['/settings?tab=billing&bview=overview'], onOpenProviders)

    expect(screen.getByTestId('aro-plan-card')).toBeTruthy()
    expect(screen.getByText('OLYQA Free Beta')).toBeTruthy()
    expect(screen.getByText(/No subscription required/i)).toBeTruthy()
    expect(screen.getByTestId('aro-usage-provider-attribution').textContent).toContain('OpenAI')
    expect(screen.getByText(/Model Provider Billing/i)).toBeTruthy()
    expect(screen.getByText('Anthropic')).toBeTruthy()
    expect(screen.getByText('Google Gemini')).toBeTruthy()
    expect(screen.getByText('OpenRouter')).toBeTruthy()

    // Nous must NEVER appear as the default OLYQA billing account or be polled automatically.
    expect(screen.queryByTestId('nous-third-party-attribution')).toBeNull()
    expect(screen.queryByText(/Manage Nous Provider Billing/i)).toBeNull()
    expect(apiMocks.fetchBillingState).not.toHaveBeenCalled()
    expect(apiMocks.fetchSubscriptionState).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /Providers & keys/i }))
    expect(onOpenProviders).toHaveBeenCalledTimes(1)
  })

  it('surfaces isolated Nous provider billing with explicit Nous Research attribution only when Nous is selected', async () => {
    $currentProvider.set('nous')
    apiMocks.fetchBillingState.mockResolvedValue({
      ok: true,
      data: {
        logged_in: false,
        free_tier_account: false,
        charge_presets: [],
        charge_presets_display: [],
        can_charge: false,
        can_change_plan: false,
        cli_billing_enabled: false
      }
    })
    apiMocks.fetchSubscriptionState.mockResolvedValue({ ok: true, data: { logged_in: false } })

    renderBilling(['/settings?tab=billing&bview=overview'])

    // Still lands on OLYQA Free Beta first, with an opt-in button for the selected external provider.
    expect(screen.getByText('OLYQA Free Beta')).toBeTruthy()
    const manageBtn = screen.getByRole('button', { name: /Manage Nous Provider Billing/i })
    fireEvent.click(manageBtn)

    const banner = await screen.findByTestId('nous-third-party-attribution')
    expect(banner.textContent).toContain('Nous Research')
    expect(banner.textContent).toContain('never OLYQA credits')
  })

  it('enforces disabled live payments and no fabricated balances in Free Beta billing adapter', async () => {
    const adapter = createFreeBetaBillingAdapter()
    expect(ARO_LIVE_PAYMENTS_ENABLED).toBe(false)
    expect(adapter.processor).toBe('none')
    expect(adapter.livePaymentsEnabled).toBe(false)

    expect(await adapter.getEntitlement()).toEqual(DEFAULT_ARO_FREE_BETA_ENTITLEMENT)

    const checkout = await adapter.createCheckoutSession({
      targetTier: 'pro',
      idempotencyKey: 'idem-1',
      returnUrl: 'aro://settings'
    })

    expect(checkout.ok).toBe(false)
    expect(checkout.code).toBe('ARO_PAYMENTS_DISABLED')

    const balance = await adapter.getManagedCreditsBalance()
    expect(balance.ok).toBe(true)
    expect(balance.data?.balanceUsd).toBeNull()
  })

  it('does not redirect unconfigured users to Nous Portal from openConnectorsAdmin', async () => {
    const opened = await openConnectorsAdmin()
    expect(opened).toBe(false)
    expect(openExternalLink).not.toHaveBeenCalled()
  })

  it('attributes Nous billing wall transparently to Nous Research and targets the isolated provider subview', () => {
    const block = {
      billing_url: 'https://portal.nousresearch.com/billing',
      is_nous: true,
      message: 'Insufficient Nous credits.',
      model: 'hermes-4',
      provider: 'nous',
      provider_label: 'Nous Portal'
    }

    setBillingBlock('sess-1', block)

    render(<BillingBanner sessionId="sess-1" />)
    expect(screen.getByText(/Nous Portal billing \(billed by Nous Research\)/i)).toBeTruthy()

    runBillingRecovery(block)
    expect($billingSettingsRequest.get()).toBe(1)
    expect($billingSettingsTargetView.get()).toBe('nous-provider')
    expect($billingBlock.get()?.sessionId).toBe('sess-1')
  })
})
