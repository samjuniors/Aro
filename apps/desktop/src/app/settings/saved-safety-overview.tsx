import { useI18n } from '@/i18n'
import type { HermesConfigRecord } from '@/types/hermes'

import { getNested } from './helpers'

interface PolicyLine {
  id: string
  label: string
  value: string
}

/**
 * A snapshot of SAVED configuration in the selected settings profile.
 * This is not the authoritative effective security policy: managed settings,
 * environment variables, runtime overrides and external tool permissions may
 * enforce additional constraints not exposed by the config record.
 *
 * Never derive a green "safe" state from a set of booleans.
 */
export function summarizeSavedAroSafety(config: HermesConfigRecord): PolicyLine[] {
  const rawMode = getNested(config, 'approvals.mode')
  const approval =
    rawMode === 'manual'
      ? 'Manual confirmation configured'
      : rawMode === 'smart'
        ? 'Smart approvals configured'
        : rawMode === 'accept_edits'
          ? 'Accept edits configured'
          : rawMode === 'plan'
            ? 'Plan mode configured'
            : rawMode === 'off'
              ? 'Approval prompts configured off'
              : 'Not specified in this profile'

  const describeBoolean = (path: string, yes: string, no: string) => {
    const raw = getNested(config, path)
    return raw === true ? yes : raw === false ? no : 'Not specified in this profile'
  }

  return [
    { id: 'approvals', label: 'Approval preference', value: approval },
    {
      id: 'secret-redaction',
      label: 'Secret redaction preference',
      value: describeBoolean('security.redact_secrets', 'Configured on', 'Configured off')
    },
    {
      id: 'checkpoints',
      label: 'Checkpoint preference',
      value: describeBoolean('checkpoints.enabled', 'Configured on', 'Configured off')
    }
  ]
}

/**
 * Never displays raw credentials, tool allowlists or hidden policy values.
 * The copy deliberately avoids claiming these preferences are enforced.
 */
export function AroSavedSafetyOverview({ config }: { config: HermesConfigRecord }) {
  const { t } = useI18n()

  return (
    <section
      aria-label={t.aroUi.savedSecurity}
      className="mb-5 space-y-3 rounded-panel border border-(--ui-border-soft) bg-card/30 p-4"
    >
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">{t.aroUi.savedSecurity}</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Values recorded in the selected configuration profile. Runtime policy,
          managed restrictions and tool-specific approvals may be different.
          These are not a live security verdict.
        </p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {summarizeSavedAroSafety(config).map(item => (
          <div className="space-y-1" key={item.id}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="text-xs font-medium text-foreground">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
