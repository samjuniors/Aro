/**
 * ARO COST & TOKEN ANALYTICS DASHBOARD
 *
 * Provides native OLYQA usage forensics and budget controls for BYOK
 * (Bring Your Own Key: OpenAI, Anthropic, Gemini, Groq, Ollama) and local models.
 * Calculates real-time spend from local token burn and SQLite session history.
 */

import { useStore } from '@nanostores/react'
import { useId, useState } from 'react'

import {
  $aroBudgetLimits,
  DEFAULT_BUDGET_LIMITS,
  formatCacheHitRate,
  formatCostUsd,
  formatTokensCount,
  getBudgetStatus,
  resetAroBudgetLimits,
  setAroBudgetLimits,
} from '@/aro/cost-hud'
import { IconCoin } from '@/aro/Icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { useI18n } from '@/i18n'
import type { IconComponent } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { $currentModel, $currentProvider, $currentUsage } from '@/store/session'

import { SettingsSection } from '../primitives'

import { resolveProviderBillingInfo } from './provider-billing-links'

export function AroCostDashboard() {
  const ids = useId()
  const { t } = useI18n()
  const usage = useStore($currentUsage)
  const budget = useStore($aroBudgetLimits)
  const currentProvider = useStore($currentProvider)
  const currentModel = useStore($currentModel)
  const providerInfo = resolveProviderBillingInfo(currentProvider)

  const [softInput, setSoftInput] = useState(budget.softLimitUsd.toString())
  const [hardInput, setHardInput] = useState(budget.hardLimitUsd.toString())

  const costUsd = usage.cost_usd ?? 0
  const status = getBudgetStatus(costUsd, budget.softLimitUsd, budget.hardLimitUsd)

  const percentOfHard =
    budget.hardLimitUsd > 0 ? Math.min(100, Math.max(0, (costUsd / budget.hardLimitUsd) * 100)) : 0

  const handleSoftBlur = () => {
    const val = parseFloat(softInput)

    if (!isNaN(val) && val > 0 && val < budget.hardLimitUsd) {
      setAroBudgetLimits({ softLimitUsd: val })
    } else {
      setSoftInput(budget.softLimitUsd.toString())
    }
  }

  const handleHardBlur = () => {
    const val = parseFloat(hardInput)

    if (!isNaN(val) && val > budget.softLimitUsd) {
      setAroBudgetLimits({ hardLimitUsd: val })
    } else {
      setHardInput(budget.hardLimitUsd.toString())
    }
  }

  const handleReset = () => {
    resetAroBudgetLimits()
    setSoftInput(DEFAULT_BUDGET_LIMITS.softLimitUsd.toString())
    setHardInput(DEFAULT_BUDGET_LIMITS.hardLimitUsd.toString())
  }

  const statusTone =
    status === 'normal'
      ? 'text-aro-mint-fg'
      : status === 'caution'
        ? 'text-(--ui-yellow)'
        : 'text-destructive'

  return (
    <SettingsSection
      icon={IconCoin as unknown as IconComponent}
      title={t.aroBilling.costTitle}
    >
      <div className="mb-4 rounded-overlay border border-(--ui-stroke-secondary) bg-(--ui-bg-quaternary) p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                Local Session & Direct API Key Spend
              </span>
              <span className="rounded-full bg-aro-mint-tint px-2 py-0.5 text-xs font-medium text-aro-mint-fg">
                Direct Provider Mode
              </span>
              <span
                className="rounded-full border border-(--ui-stroke-secondary) px-2 py-0.5 text-xs text-(--ui-text-tertiary)"
                data-testid="aro-usage-provider-attribution"
              >
                Billed by: {providerInfo ? providerInfo.chargingParty : currentProvider || 'Your model provider (BYOK)'}
                {currentModel ? ` · ${currentModel}` : ''}
              </span>
            </div>
            <p className="mt-1 text-xs text-(--ui-text-tertiary)">
              Tokens and costs are estimated locally from observed session activity and reference rates. Estimates may
              differ from authoritative provider invoices — check your model provider&apos;s billing dashboard for exact
              charges.
            </p>
          </div>
        </div>

        {/* 4 Stat Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-control border border-(--ui-stroke-tertiary) bg-(--ui-bg-secondary) p-3">
            <span className="text-xs text-(--ui-text-tertiary)">{t.aroBilling.estimatedSpend}</span>
            <div className={cn('mt-1 text-lg font-bold tabular-nums', statusTone)}>
              {formatCostUsd(costUsd)}
            </div>
          </div>

          <div className="rounded-control border border-(--ui-stroke-tertiary) bg-(--ui-bg-secondary) p-3">
            <span className="text-xs text-(--ui-text-tertiary)">{t.aroBilling.totalTokens}</span>
            <div className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatTokensCount(usage.total)}
            </div>
          </div>

          <div className="rounded-control border border-(--ui-stroke-tertiary) bg-(--ui-bg-secondary) p-3">
            <span className="text-xs text-(--ui-text-tertiary)">Prompt / Completion</span>
            <div className="mt-1 text-sm font-medium tabular-nums text-foreground">
              {formatTokensCount(usage.input)} / {formatTokensCount(usage.output)}
            </div>
          </div>

          <div className="rounded-control border border-(--ui-stroke-tertiary) bg-(--ui-bg-secondary) p-3">
            <span className="text-xs text-(--ui-text-tertiary)">{t.aroBilling.promptCacheHit}</span>
            <div className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatCacheHitRate(usage.cache_hit_pct)}
            </div>
          </div>
        </div>

        {/* Budget Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-(--ui-text-tertiary)">
            <span id={`${ids}-budget`}>Budget Utilization ({percentOfHard.toFixed(1)}%)</span>
            <span>
              Soft: ${budget.softLimitUsd.toFixed(2)} | Hard: ${budget.hardLimitUsd.toFixed(2)}
            </span>
          </div>
          <div className="mt-1.5">
            <Progress
              aria-labelledby={`${ids}-budget`}
              destructive={status === 'warning' || status === 'exceeded'}
              fillClassName={
                status === 'normal'
                  ? 'bg-(--ui-green)'
                  : status === 'caution'
                    ? 'bg-(--ui-yellow)'
                    : undefined
              }
              size="default"
              value={percentOfHard}
            />
          </div>
        </div>

        {/* Budget Limit Controls */}
        <div className="mt-4 flex flex-wrap items-center gap-4 pt-2 border-t border-(--ui-stroke-tertiary)">
          <div className="flex items-center gap-2">
            <label className="text-xs text-(--ui-text-tertiary)" htmlFor={`${ids}-soft`}>
              Soft Warning ($):
            </label>
            <Input
              className="h-7 w-20 text-xs tabular-nums"
              id={`${ids}-soft`}
              min="0.1"
              onBlur={handleSoftBlur}
              onChange={e => setSoftInput(e.target.value)}
              step="0.5"
              type="number"
              value={softInput}
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-(--ui-text-tertiary)" htmlFor={`${ids}-hard`}>
              Hard Cap ($):
            </label>
            <Input
              className="h-7 w-20 text-xs tabular-nums"
              id={`${ids}-hard`}
              min="0.5"
              onBlur={handleHardBlur}
              onChange={e => setHardInput(e.target.value)}
              step="0.5"
              type="number"
              value={hardInput}
            />
          </div>

          <Button
            className="text-xs text-(--ui-text-tertiary) hover:text-foreground"
            onClick={handleReset}
            size="xs"
            variant="ghost"
          >
            Reset Defaults
          </Button>
        </div>
      </div>
    </SettingsSection>
  )
}

