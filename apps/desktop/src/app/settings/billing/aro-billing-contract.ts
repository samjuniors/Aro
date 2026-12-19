/**
 * Payment-provider-independent future billing contract for OLYQA.
 *
 * Launch posture (OLYQA Free Beta):
 *   - Live payments are DISABLED (`ARO_LIVE_PAYMENTS_ENABLED === false`).
 *   - No hardcoded prices, no fake checkout, no live payment credentials,
 *     no fabricated OLYQA credits or balances.
 *   - BYOK model usage is billed directly by the user's chosen model provider
 *     and tracked separately from any future OLYQA-managed credits.
 *
 * Future processors (Paddle Merchant of Record or Stripe) will implement
 * `AroBillingProviderAdapter` backed by server-authoritative entitlements,
 * signed webhook verification, and idempotent billing events.
 */

export const ARO_LIVE_PAYMENTS_ENABLED = false as const

export type AroPlanTier = 'free_beta' | 'pro' | 'managed_ai'
export type AroPaymentProcessor = 'none' | 'paddle' | 'stripe'
export type AroEntitlementStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'refunded'

export interface AroEntitlement {
  tier: AroPlanTier
  label: string
  status: AroEntitlementStatus
  chargingParty: 'none' | 'aro'
  entitlementVersion: number
  source: 'local_free_beta' | 'server_authoritative'
  validUntil: string | null
  features: {
    byokProviders: true
    offlineWorkspace: true
    localRuntime: true
    cloudSync: boolean
    managedAiCredits: boolean
  }
}

/**
 * Strict accounting separation between user-owned BYOK spend and future
 * OLYQA-managed credit spend. External provider credits are NEVER OLYQA credits.
 */
export interface AroSpendAttribution {
  userProviderSpend: {
    providerId: string
    providerLabel: string
    chargingParty: string
    estimatedUsd: number
    inputTokens: number
    outputTokens: number
    totalTokens: number
    isEstimate: true
    disclaimer: string
  }
  aroManagedSpend: {
    enabled: false
    balanceUsd: null
    spentUsd: null
    currency: 'USD'
  }
}

export interface AroUsageBudgetPolicy {
  softAlertUsd: number
  hardStopUsd: number
  enforceHardStopOnManagedCredits: boolean
}

export interface AroBillingRateLimitPolicy {
  maxCheckoutAttemptsPerHour: number
  maxCreditPurchasesPerDay: number
  newAccountSpendCeilingUsd: number | null
}

export type AroBillingWebhookEventType =
  | 'subscription.created'
  | 'subscription.updated'
  | 'subscription.canceled'
  | 'payment.succeeded'
  | 'payment.refunded'
  | 'payment.disputed'
  | 'credits.granted'

export interface AroBillingWebhookEvent {
  /** Globally unique idempotency key persisted in the billing ledger. */
  eventId: string
  processor: Exclude<AroPaymentProcessor, 'none'>
  type: AroBillingWebhookEventType
  occurredAt: string
  verifiedSignature: boolean
  accountId: string
  payload: Record<string, unknown>
}

export interface AroCheckoutRequest {
  targetTier: Exclude<AroPlanTier, 'free_beta'>
  idempotencyKey: string
  returnUrl: string
}

export interface AroBillingMutationResult<T = unknown> {
  ok: boolean
  code: 'OK' | 'ARO_PAYMENTS_DISABLED' | 'UNCONFIGURED_PROCESSOR' | 'RATE_LIMITED' | 'PROVIDER_ERROR'
  message: string
  data?: T
}

export interface AroBillingProviderAdapter {
  readonly processor: AroPaymentProcessor
  readonly livePaymentsEnabled: boolean
  getEntitlement(): Promise<AroEntitlement>
  createCheckoutSession(request: AroCheckoutRequest): Promise<AroBillingMutationResult<{ checkoutUrl: string }>>
  cancelSubscription(idempotencyKey: string): Promise<AroBillingMutationResult>
  getManagedCreditsBalance(): Promise<AroBillingMutationResult<{ balanceUsd: number | null }>>
}

export const DEFAULT_ARO_FREE_BETA_ENTITLEMENT: AroEntitlement = Object.freeze<AroEntitlement>({
  tier: 'free_beta',
  label: 'OLYQA Free Beta',
  status: 'active',
  chargingParty: 'none',
  entitlementVersion: 1,
  source: 'local_free_beta',
  validUntil: null,
  features: {
    byokProviders: true,
    offlineWorkspace: true,
    localRuntime: true,
    cloudSync: false,
    managedAiCredits: false
  }
})

/**
 * Default adapter shipped in OLYQA Free Beta. Works with zero payment processor
 * configured and refuses live charge/checkout actions deterministically.
 */
export function createFreeBetaBillingAdapter(): AroBillingProviderAdapter {
  return {
    processor: 'none',
    livePaymentsEnabled: ARO_LIVE_PAYMENTS_ENABLED,
    async getEntitlement() {
      return DEFAULT_ARO_FREE_BETA_ENTITLEMENT
    },
    async createCheckoutSession() {
      return {
        ok: false,
        code: 'ARO_PAYMENTS_DISABLED',
        message: 'OLYQA Free Beta does not collect payments or activate subscriptions yet.'
      }
    },
    async cancelSubscription() {
      return {
        ok: false,
        code: 'ARO_PAYMENTS_DISABLED',
        message: 'No active OLYQA subscription exists during Free Beta.'
      }
    },
    async getManagedCreditsBalance() {
      return {
        ok: true,
        code: 'OK',
        message: 'Managed OLYQA credits are not enabled during Free Beta.',
        data: { balanceUsd: null }
      }
    }
  }
}
