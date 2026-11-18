import { useStore } from '@nanostores/react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/i18n'
import { BarChart3, CreditCard, ExternalLink, Package, Wrench } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { $currentProvider } from '@/store/session'

import { useRouteEnumParam } from '../../hooks/use-route-enum-param'
import {
  ListRow,
  ListRowSkeleton,
  SectionHeading,
  SectionHeadingSkeleton,
  SettingsContent,
  SettingsSection
} from '../primitives'

import { RowValue } from './account-row-value'
import { AroCostDashboard } from './aro-cost-dashboard'
import { AroPlanSection, ProviderBillingLinksSection } from './aro-plan-section'
import { BillingApiProvider } from './api'
import { AutoReloadRow } from './auto-reload-row'
import { clampAmount, formatMoney } from './billing-amounts'
import { CurrentPlanCard } from './current-plan-card'
import { type BillingDevFixtureName, billingDevFixtures } from './dev-fixtures'
import { StepUpInlineAction } from './inline-feedback'
import { openExternal } from './open-external'
import { BillingPlansView } from './plans-view'
import { isNousProviderSelected } from './provider-billing-links'
import { createSimulatedBillingApi } from './simulated-api'
import type { BillingStateResponse } from './types'
import {
  type BillingAccountRowView,
  type BillingNoticeView,
  type BillingUsageRowView,
  deriveBillingView,
  useBillingState,
  useSubscriptionState
} from './use-billing-state'
import { useChargeFlow } from './use-charge-poller'
import { useStepUpFlow } from './use-step-up'

// `bview` mirrors the settings pview/kview sub-view pattern (deep-linkable, replace
// navigation).
//   - `overview`: Aro Plan (Free Beta BYOK) + Usage & Costs + Provider Billing links
//   - `usage`: Usage & Costs forensics focus
//   - `nous-provider`: Isolated third-party Nous Portal provider billing (only when
//     explicitly requested or when Nous is the active inference provider)
//   - `plans`: Legacy sub-view alias for the isolated Nous provider plans grid
export const BILLING_VIEWS = ['overview', 'usage', 'nous-provider', 'plans'] as const
export type BillingSubView = (typeof BILLING_VIEWS)[number]

const FEATURE_BILLING_INVOICES = false

const BILLING_DEV_FIXTURE_NAMES = import.meta.env.DEV
  ? (Object.keys(billingDevFixtures) as BillingDevFixtureName[])
  : []

type BillingFixtureSelection = 'live' | BillingDevFixtureName

function SummaryCard({ label, value, tone }: { label: string; tone?: 'muted' | 'primary'; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">{label}</div>
      <div
        className={cn(
          'mt-1 min-w-0 truncate text-lg font-semibold tabular-nums',
          tone === 'primary' ? 'text-(--ui-green)' : tone === 'muted' ? 'text-(--ui-text-tertiary)' : 'text-foreground'
        )}
      >
        {value}
      </div>
    </div>
  )
}

function NoticeCard({ notice }: { notice: BillingNoticeView }) {
  const warn = notice.tone === 'warn'

  return (
    <div className={cn('mb-6 rounded-overlay p-4', warn ? 'bg-(--ui-yellow)/10' : 'bg-(--ui-bg-quaternary)')}>
      <div
        className={cn(
          'text-[length:var(--conversation-text-font-size)] font-medium',
          warn ? 'text-(--ui-yellow)' : 'text-foreground'
        )}
      >
        {notice.title}
      </div>
      <div className="mt-1 text-[length:var(--conversation-caption-font-size)] leading-(--conversation-caption-line-height) text-(--ui-text-tertiary)">
        {notice.message}
      </div>
      {notice.action &&
        (notice.action.onSelect ? (
          // In-app action (free-tier sign-in): a plain button, no external-link
          // glyph — nothing leaves the app.
          <Button className="mt-3" onClick={notice.action.onSelect} size="sm" type="button" variant="outline">
            {notice.action.label}
          </Button>
        ) : (
          <Button
            className="mt-3"
            onClick={() => openExternal(notice.action?.url)}
            size="sm"
            type="button"
            variant="outline"
          >
            {notice.action.label}
            <ExternalLink className="size-3.5" />
          </Button>
        ))}
    </div>
  )
}

// The payment method as it rides in the "Payment & credits" heading: the current
// card (muted) plus a single underline text action (Update / Add payment method).
function PaymentMethodAside({ row }: { row: BillingAccountRowView }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {row.value && (
        <span className="min-w-0 truncate text-[length:var(--conversation-caption-font-size)] font-normal text-(--ui-text-tertiary)">
          {row.value}
        </span>
      )}
      {row.action && (
        <Button
          disabled={row.action.disabled}
          onClick={row.action.url ? () => openExternal(row.action?.url) : undefined}
          size="sm"
          type="button"
          variant="textStrong"
        >
          {row.action.label}
        </Button>
      )}
    </div>
  )
}

function AccountRow({ billing, row }: { billing?: BillingStateResponse; row: BillingAccountRowView }) {
  if (row.id === 'buy_credits' && row.action && row.chips && billing?.can_charge && billing.cli_billing_enabled) {
    return <BuyCreditsRow billing={billing} row={row} />
  }

  if (row.id === 'auto_reload' && billing?.auto_reload) {
    return <AutoReloadRow autoReload={billing.auto_reload} bounds={billing} row={row} />
  }

  return (
    <ListRow
      action={<RowValue row={row} />}
      below={
        row.caption ? (
          <div className="mt-1 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
            {row.caption}
          </div>
        ) : undefined
      }
      description={row.description}
      key={row.id}
      title={row.title}
    />
  )
}

function BuyCreditsRow({ billing, row }: { billing: BillingStateResponse; row: BillingAccountRowView }) {
  const { t } = useI18n()
  const b = t.settings.billing

  const presets = useMemo(
    () =>
      billing.charge_presets.map((amount, index) => ({
        amount,
        label: billing.charge_presets_display[index] || formatMoney(amount)
      })),
    [billing.charge_presets, billing.charge_presets_display]
  )

  const initialAmount = presets[0]?.amount ?? billing.min_usd ?? ''
  const [amount, setAmount] = useState(initialAmount)
  const flow = useChargeFlow()
  const busy = flow.phase === 'charging' || flow.phase === 'polling'
  const controlsDisabled = busy || !billing.card
  const clampedAmount = clampAmount(amount, billing)
  const canBuy = !controlsDisabled && clampedAmount !== ''

  const startBuy = () => {
    if (!canBuy) {
      return
    }

    setAmount(clampedAmount)
    void flow.start(clampedAmount)
  }

  return (
    <ListRow
      action={
        <>
          <SegmentedControl
            disabled={controlsDisabled}
            onChange={value => setAmount(value)}
            options={presets.map(preset => ({ id: preset.amount, label: preset.label }))}
            value={amount}
          />
          <Input
            aria-label={b.buyCredits.customAmount}
            containerClassName="w-16"
            disabled={controlsDisabled}
            inputMode="decimal"
            max={billing.max_usd ?? undefined}
            min={billing.min_usd ?? undefined}
            onBlur={() => setAmount(clampedAmount)}
            onChange={event => {
              flow.reset()
              setAmount(event.target.value)
            }}
            placeholder={billing.min_usd ?? ''}
            prefix="$"
            size="xs"
            step="0.01"
            type="number"
            value={amount}
          />
          <Button disabled={!canBuy} onClick={startBuy} size="xs" type="button" variant="secondary">
            {b.buyCredits.buyButton}
          </Button>
        </>
      }
      below={
        <BuyCreditsOutcome
          amount={clampedAmount}
          busy={busy}
          onPortal={openExternal}
          onRetry={() => {
            if (!clampedAmount) {
              return
            }

            void flow.start(clampedAmount)
          }}
          outcome={flow.outcome}
        />
      }
      description={row.description}
      key={row.id}
      title={row.title}
    />
  )
}

function BuyCreditsOutcome({
  amount,
  busy,
  onPortal,
  onRetry,
  outcome
}: {
  amount: string
  busy: boolean
  onPortal: (url?: string) => void
  onRetry: () => void
  outcome: ReturnType<typeof useChargeFlow>['outcome']
}) {
  const { t } = useI18n()
  const b = t.settings.billing
  const stepUp = useStepUpFlow()

  if (busy) {
    return (
      <div className="mt-2 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
        {b.buyCredits.processing}
      </div>
    )
  }

  if (!outcome) {
    return null
  }

  if (outcome.kind === 'success') {
    return (
      <div className="mt-2 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
        {b.buyCredits.added(formatMoney(outcome.amountUsd ?? amount))}
      </div>
    )
  }

  if (outcome.kind === 'ambiguous') {
    return (
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
        <span>
          {outcome.title}: {outcome.message}
        </span>
        {outcome.portalUrl && (
          <Button onClick={() => onPortal(outcome.portalUrl)} size="sm" type="button" variant="outline">
            {b.buyCredits.openPortal}
            <ExternalLink className="size-3.5" />
          </Button>
        )}
      </div>
    )
  }

  const portalUrl = outcome.action?.type === 'portal' ? outcome.action.url : undefined

  return (
    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
      <span>
        {outcome.title}: {outcome.message}
      </span>
      {outcome.action?.type === 'retry' && (
        <Button onClick={onRetry} size="sm" type="button" variant="outline">
          {b.buyCredits.retry}
        </Button>
      )}
      {outcome.action?.type === 'step_up' && <StepUpInlineAction flow={stepUp} />}
      {portalUrl && (
        <Button onClick={() => onPortal(portalUrl)} size="sm" type="button" variant="outline">
          {b.buyCredits.openPortal}
          <ExternalLink className="size-3.5" />
        </Button>
      )}
    </div>
  )
}

function UsageBar({ bar, fallbackLabel }: { bar?: BillingUsageRowView['bar']; fallbackLabel: string }) {
  const { t } = useI18n()

  const resolvedBar = bar ?? {
    label: t.settings.billing.usageLabel(fallbackLabel),
    state: 'neutral',
    tone: 'topup',
    value: 0
  }

  // Plain shared primitive — no bespoke track chrome. Only the fill tone carries
  // billing meaning: destructive when over-limit, green for healthy remaining
  // credits, muted otherwise. Color rides the sanctioned `fillClassName` override.
  const isOk = resolvedBar.state === 'ok' && (resolvedBar.tone === 'subscription' || resolvedBar.tone === 'topup')

  return (
    <Progress
      aria-label={resolvedBar.label}
      destructive={resolvedBar.state === 'danger'}
      fillClassName={resolvedBar.state === 'danger' ? undefined : isOk ? 'bg-(--ui-green)' : 'bg-muted-foreground/45'}
      fillStyle={{ minWidth: resolvedBar.value > 0 ? 4 : undefined }}
      size="lg"
      value={resolvedBar.value}
    />
  )
}

function UsageRow({ row }: { row: BillingUsageRowView }) {
  return (
    <div className="@container">
      <div className="grid min-w-0 gap-2 py-3 @2xl:grid-cols-[minmax(0,180px)_minmax(0,1fr)_220px] @2xl:items-center @2xl:gap-4">
        <div className="min-w-0">
          <div className="text-[length:var(--conversation-text-font-size)] font-medium text-foreground">
            {row.title}
          </div>
          <div className="mt-1 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
            {row.caption}
          </div>
        </div>
        <div className="min-w-0">
          <UsageBar bar={row.bar} fallbackLabel={row.title} />
        </div>
        <div
          className={cn(
            'min-w-0 whitespace-nowrap text-[length:var(--conversation-text-font-size)] font-medium tabular-nums @2xl:w-[220px] @2xl:flex-none @2xl:text-right',
            row.bar?.state === 'danger' ? 'text-destructive' : 'text-foreground'
          )}
        >
          {row.value}
        </div>
      </div>
    </div>
  )
}

// DEV-only preview switcher: swaps the whole page onto a canned fixture so every
// billing state can be reviewed without a matching live account. Marked with a
// wrench + "preview" so it never reads as a shipping control (it's compiled out of
// production builds entirely).
function BillingFixtureSelect({
  onValueChange,
  value
}: {
  onValueChange: (value: BillingFixtureSelection) => void
  value: BillingFixtureSelection
}) {
  const { t } = useI18n()
  const b = t.settings.billing

  return (
    <div className="flex items-center gap-1.5 text-(--ui-text-tertiary)">
      <Wrench className="size-3.5 shrink-0" />
      <span className="text-xs font-normal">{b.preview}</span>
      <Select onValueChange={value => onValueChange(value as BillingFixtureSelection)} value={value}>
        <SelectTrigger
          aria-label="Billing preview fixture (dev only)"
          className="h-7 w-36 border-dashed border-(--ui-stroke-secondary) bg-transparent px-2 text-xs font-normal text-(--ui-text-tertiary) shadow-none hover:bg-(--ui-bg-tertiary) focus-visible:ring-0 focus-visible:ring-offset-0 data-[state=open]:bg-(--ui-bg-tertiary)"
          size="sm"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value="live">live</SelectItem>
          {BILLING_DEV_FIXTURE_NAMES.map(name => (
            <SelectItem key={name} value={name}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function BillingHeader({
  fixtureName,
  onFixtureChange
}: {
  fixtureName?: BillingFixtureSelection
  onFixtureChange?: (value: BillingFixtureSelection) => void
}) {
  const { t } = useI18n()

  return (
    <SectionHeading
      aside={
        import.meta.env.DEV && fixtureName && onFixtureChange ? (
          <BillingFixtureSelect onValueChange={onFixtureChange} value={fixtureName} />
        ) : undefined
      }
      icon={BarChart3}
      page
      title={t.settings.nav.billing}
    />
  )
}

// Loading shape for the billing overview: three summary cards over the Plan /
// Payment & credits / Usage sections. Rendered under the real header.
function BillingSkeleton() {
  return (
    <>
      <div className="@container mb-6">
        <div className="grid gap-3 @2xl:grid-cols-3">
          {[0, 1, 2].map(i => (
            <div className="min-w-0 space-y-2" key={i}>
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-20" />
            </div>
          ))}
        </div>
      </div>
      {[0, 1, 2].map(section => (
        <section className="mb-6" key={section}>
          <SectionHeadingSkeleton />
          <div className="grid gap-1">
            <ListRowSkeleton />
            <ListRowSkeleton />
          </div>
        </section>
      ))}
    </>
  )
}

/**
 * Isolated third-party Nous Portal provider billing panel.
 *
 * Mounted ONLY when the user explicitly selects Nous as their inference
 * provider or opens the dedicated third-party Nous provider billing subview.
 * Transparently identifies Nous Research as the charging party and never
 * presents Nous credits as Aro credits.
 */
export function NousProviderBillingPanel({
  fixtureName,
  onFixtureChange,
  onBackToAro,
  subView,
  setSubView
}: {
  fixtureName?: BillingFixtureSelection
  onFixtureChange?: (value: BillingFixtureSelection) => void
  onBackToAro?: () => void
  subView: BillingSubView
  setSubView: (next: BillingSubView) => void
}) {
  const { t } = useI18n()
  const b = t.settings.billing

  const billingState = useBillingState()
  const subscriptionState = useSubscriptionState()

  const attributionBanner = (
    <div
      className="mb-5 rounded-overlay border border-(--ui-stroke-secondary) bg-(--ui-bg-quaternary) p-3.5 text-aro-xs text-(--ui-text-secondary)"
      data-testid="nous-third-party-attribution"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-foreground">
          Third-Party Provider Billing — Nous Research (External Provider)
        </span>
        {onBackToAro && (
          <Button onClick={onBackToAro} size="xs" type="button" variant="ghost">
            Back to Aro Plan & Usage
          </Button>
        )}
      </div>
      <p className="mt-1 leading-relaxed text-(--ui-text-tertiary)">
        Subscriptions, balances, and charges below are billed by <strong>Nous Research</strong> for Nous Portal
        inference, not by Aro. Nous credits are external provider credits and are never Aro credits.
      </p>
    </div>
  )

  if (billingState.isPending) {
    return (
      <>
        {attributionBanner}
        <BillingSkeleton />
      </>
    )
  }

  const billingResult = billingState.data
  const subscriptionResult = subscriptionState.data
  const view = deriveBillingView(billingResult, subscriptionResult, b)
  const billing = billingResult?.ok ? billingResult.data : undefined

  const { paymentRow, refillRow, topupRow } = view
  const accountRows = [topupRow, refillRow].filter((row): row is BillingAccountRowView => row !== undefined)
  const showPlans = subView === 'plans' && view.status === 'normal' && Boolean(view.plan?.action)

  if (showPlans) {
    return (
      <>
        {attributionBanner}
        <BillingPlansView onBack={() => setSubView('nous-provider')} tiers={view.tiers} />
      </>
    )
  }

  return (
    <>
      {attributionBanner}

      {view.notice && <NoticeCard notice={view.notice} />}

      <div className="@container mb-6">
        <div className="grid gap-3 @2xl:grid-cols-3">
          {view.summary.map(item => (
            <SummaryCard key={item.label} label={item.label} tone={item.tone} value={item.value} />
          ))}
        </div>
      </div>

      {view.plan && (
        <SettingsSection icon={Package} title={b.sections.plan}>
          <CurrentPlanCard onViewPlans={() => setSubView('plans')} plan={view.plan} />
          {view.planFootnote && (
            <div className="mt-1 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
              {view.planFootnote}
            </div>
          )}
        </SettingsSection>
      )}

      {(paymentRow || accountRows.length > 0) && (
        <SettingsSection
          aside={paymentRow ? <PaymentMethodAside row={paymentRow} /> : undefined}
          icon={CreditCard}
          title={b.sections.paymentAndCredits}
        >
          {accountRows.map(row => (
            <AccountRow billing={billing} key={row.id} row={row} />
          ))}
        </SettingsSection>
      )}

      {view.usageRows.length > 0 && (
        <SettingsSection icon={BarChart3} title={b.sections.usage}>
          <div className="@container">
            {view.usageRows.map(row => (
              <UsageRow key={row.id} row={row} />
            ))}
          </div>
        </SettingsSection>
      )}

      {FEATURE_BILLING_INVOICES ? (
        <SectionHeading icon={BarChart3} title={t.settings.billing.sections.invoices} />
      ) : null}
    </>
  )
}

function BillingSettingsContent({
  fixtureName,
  onFixtureChange,
  onOpenProviders
}: {
  fixtureName?: BillingFixtureSelection
  onFixtureChange?: (value: BillingFixtureSelection) => void
  onOpenProviders?: () => void
}) {
  const [subView, setSubView] = useRouteEnumParam<BillingSubView>('bview', BILLING_VIEWS, 'overview')
  const currentProvider = useStore($currentProvider)
  const nousExplicitlySelected = isNousProviderSelected(currentProvider)
  const showIsolatedNousView = subView === 'nous-provider' || subView === 'plans'

  if (showIsolatedNousView) {
    return (
      <SettingsContent>
        <BillingHeader fixtureName={fixtureName} onFixtureChange={onFixtureChange} />
        <NousProviderBillingPanel
          fixtureName={fixtureName}
          onBackToAro={() => setSubView('overview')}
          onFixtureChange={onFixtureChange}
          setSubView={setSubView}
          subView={subView}
        />
      </SettingsContent>
    )
  }

  return (
    <SettingsContent>
      <BillingHeader />

      {subView !== 'usage' && <AroPlanSection onOpenProviders={onOpenProviders} />}

      <AroCostDashboard />

      {subView !== 'usage' && <ProviderBillingLinksSection />}

      {nousExplicitlySelected && (
        <div className="mt-2 rounded-overlay border border-(--ui-stroke-secondary) bg-(--ui-bg-quaternary)/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-aro-sm font-semibold text-foreground">
                Active external provider: Nous Portal (billed by Nous Research)
              </div>
              <p className="mt-0.5 text-aro-xs text-(--ui-text-tertiary)">
                You selected Nous as your inference provider. Manage your Nous Research credits or subscription
                separately from your Aro Free Beta plan.
              </p>
            </div>
            <Button onClick={() => setSubView('nous-provider')} size="sm" type="button" variant="outline">
              Manage Nous Provider Billing
            </Button>
          </div>
        </div>
      )}
    </SettingsContent>
  )
}

function BillingSettingsWithDevFixtures({ onOpenProviders }: { onOpenProviders?: () => void }) {
  const [fixtureName, setFixtureName] = useState<BillingFixtureSelection>('live')
  const queryClient = useQueryClient()

  const simulatedApi = useMemo(
    () => (fixtureName !== 'live' ? createSimulatedBillingApi(billingDevFixtures[fixtureName]) : null),
    [fixtureName]
  )

  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ['billing'] })
  }, [queryClient, simulatedApi])

  return (
    <BillingApiProvider value={simulatedApi}>
      <BillingSettingsContent
        fixtureName={fixtureName}
        onFixtureChange={setFixtureName}
        onOpenProviders={onOpenProviders}
      />
    </BillingApiProvider>
  )
}

export function BillingSettings({ onOpenProviders }: { onOpenProviders?: () => void } = {}) {
  if (import.meta.env.DEV) {
    return <BillingSettingsWithDevFixtures onOpenProviders={onOpenProviders} />
  }

  return <BillingSettingsContent onOpenProviders={onOpenProviders} />
}
