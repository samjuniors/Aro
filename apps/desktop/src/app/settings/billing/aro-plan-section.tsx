import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { ExternalLink, KeyRound, Package, ShieldLock } from '@/lib/icons'

import { ListRow, SettingsSection } from '../primitives'

import { ARO_LIVE_PAYMENTS_ENABLED, DEFAULT_ARO_FREE_BETA_ENTITLEMENT } from './aro-billing-contract'
import { openExternal } from './open-external'
import { BYOK_PROVIDER_BILLING_DIRECTORY } from './provider-billing-links'

interface AroPlanSectionProps {
  onOpenProviders?: () => void
}

/**
 * OLYQA Plan section — reflects OLYQA's actual Free Beta BYOK launch model.
 * Never fabricates OLYQA balances, credits, or fake checkout screens.
 */
export function AroPlanSection({ onOpenProviders }: AroPlanSectionProps) {
  const { t } = useI18n()
  const entitlement = DEFAULT_ARO_FREE_BETA_ENTITLEMENT

  return (
    <SettingsSection icon={Package} title={t.aroBilling.planTitle}>
      <div
        className="mb-4 rounded-overlay border border-(--ui-stroke-secondary) bg-(--ui-bg-quaternary) p-4"
        data-testid="aro-plan-card"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-semibold text-foreground">{entitlement.label}</span>
              <span className="rounded-full bg-aro-mint-tint px-2 py-0.5 text-aro-xs font-medium text-aro-mint-fg">
                Active
              </span>
              <span className="rounded-full border border-(--ui-stroke-secondary) px-2 py-0.5 text-aro-xs text-(--ui-text-tertiary)">
                BYOK · No subscription required
              </span>
            </div>
            <p className="mt-1.5 text-aro-sm leading-relaxed text-(--ui-text-secondary)">
              Use OLYQA locally with your own model API keys (OpenAI, Anthropic, Google Gemini, OpenRouter, or compatible
              local endpoints). Model inference is billed directly by your chosen provider — OLYQA does not charge a
              subscription or collect payments during Free Beta.
            </p>
          </div>
          {onOpenProviders && (
            <Button onClick={onOpenProviders} size="sm" type="button" variant="outline">
              <KeyRound className="size-3.5" />
              Models & Providers
            </Button>
          )}
        </div>

        <div className="mt-4 grid gap-2 border-t border-(--ui-stroke-tertiary) pt-3 text-aro-xs text-(--ui-text-tertiary) sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <ShieldLock className="mt-0.5 size-3.5 shrink-0 text-(--ui-text-secondary)" />
            <span>
              API keys are stored locally using OS-backed secure storage where available. External provider credits are
              never treated as OLYQA credits.
            </span>
          </div>
          <div>
            <span className="font-medium text-foreground">Future plans:</span> Optional OLYQA Pro and OLYQA-managed AI
            tiers are planned after Free Beta.{' '}
            {ARO_LIVE_PAYMENTS_ENABLED ? '' : 'Checkout and billing are currently disabled.'}
          </div>
        </div>
      </div>
    </SettingsSection>
  )
}

/**
 * Direct links to each BYOK provider's own billing dashboard so users can
 * inspect authoritative invoices and credit balances with the actual vendor.
 */
export function ProviderBillingLinksSection() {
  const { t } = useI18n()
  return (
    <SettingsSection icon={ExternalLink} title={t.aroBilling.providerBilling}>
      <div className="rounded-overlay border border-(--ui-stroke-secondary) bg-(--ui-bg-quaternary)/50 px-3">
        {BYOK_PROVIDER_BILLING_DIRECTORY.map(provider => (
          <ListRow
            action={
              provider.billingUrl ? (
                <Button
                  onClick={() => openExternal(provider.billingUrl ?? undefined)}
                  size="xs"
                  type="button"
                  variant="outline"
                >
                  Open billing
                  <ExternalLink className="size-3" />
                </Button>
              ) : (
                <span className="text-aro-xs text-(--ui-text-tertiary)">{t.aroBilling.local}</span>
              )
            }
            description={provider.note}
            key={provider.id}
            title={provider.label}
          />
        ))}
      </div>
    </SettingsSection>
  )
}
