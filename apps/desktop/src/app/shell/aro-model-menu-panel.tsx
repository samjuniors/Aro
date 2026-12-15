import type { ModelCapabilities } from '@hermes/shared'
import { type ReactNode, useContext, useMemo } from 'react'

import { IconBolt, IconBrain } from '@/aro/Icons'
import { Toggle } from '@/aro/ui'
import { useI18n } from '@/i18n'
import { catalogProviderMatches, currentModelCapabilities } from '@/lib/model-options'
import { providerDisplayName } from '@/lib/model-status-label'
import { isThinkingEnabled, resolveReasoningEffort } from '@/lib/reasoning-effort'

import { resolveFastControl } from './model-edit-submenu'
import { ModelMenuCloseContext } from './model-menu-panel'
import { type ModelMenuHostProps, useModelMenuController } from './use-model-menu-controller'

/**
 * Reasoning-effort levels — Codex-style strength ramp: the further right,
 * the hotter the accent color (neutral → cyan → iris → amber → rose).
 */
export const EFFORTS = [
  {
    id: 'minimal',
    label: 'Minimal',
    short: 'Min',
    color: 'var(--aro-ink-3)',
    desc: 'Direct response with minimal or zero hidden reasoning tokens. Fastest and most economical.'
  },
  {
    id: 'low',
    label: 'Low',
    short: 'Low',
    color: 'var(--aro-cyan)',
    desc: 'Light reasoning for quick edits, renames, syntax adjustments and single-file fixes.'
  },
  {
    id: 'medium',
    label: 'Medium',
    short: 'Med',
    color: 'var(--aro-iris-soft)',
    desc: 'Balanced thinking for day-to-day coding, feature logic, and debugging — the ideal default.'
  },
  {
    id: 'high',
    label: 'High',
    short: 'High',
    color: 'var(--aro-amber)',
    desc: 'Deep multi-step reasoning for intricate bugs, complex refactors, and architectural choices.'
  },
  {
    id: 'ultra',
    label: 'Ultra',
    short: 'Ultra',
    color: 'var(--aro-rose)',
    desc: 'Maximum reasoning power — formal proofs, wide migrations, and challenging systems problems.'
  }
] as const

/**
 * Determines whether a model supports reasoning effort / extended thinking.
 * Prioritizes backend capabilities when reported, and falls back to authoritative family heuristics.
 */
export function checkModelSupportsReasoning(model: string, caps?: ModelCapabilities): boolean {
  if (typeof caps?.reasoning === 'boolean') {
    return caps.reasoning
  }

  const norm = (model || '').toLowerCase()

  // Definitive non-reasoning models
  if (
    norm.includes('gpt-4o') ||
    norm.includes('gpt-4-turbo') ||
    norm.includes('gpt-3.5') ||
    norm.includes('claude-3-5') ||
    norm.includes('claude-3-opus') ||
    norm.includes('claude-3-haiku') ||
    norm.includes('gemini-1.5') ||
    (norm.includes('gemini-2.0') && !norm.includes('thinking')) ||
    norm.includes('llama-3') ||
    norm.includes('mistral') ||
    norm.includes('codestral')
  ) {
    return false
  }

  // Definitive reasoning / thinking models
  if (
    norm.includes('o1') ||
    norm.includes('o3') ||
    norm.includes('claude-3-7') ||
    norm.includes('claude-sonnet-4') ||
    norm.includes('deepseek-r1') ||
    norm.includes('r1') ||
    norm.includes('reasoner') ||
    norm.includes('thinking') ||
    norm.includes('qwq')
  ) {
    return true
  }

  return false
}

/**
 * Resolves the maximum reasoning-effort index (0..4) supported by a given model.
 * Clamps to 0 if the model does not support reasoning.
 * Models with bounded thinking (e.g. Claude 3.7 Sonnet, Kimi K2, Grok 3) top out at High (index 3).
 * Models with unrestricted reasoning (OpenAI o1/o3-mini, DeepSeek R1) reach Ultra (index 4).
 */
export function resolveMaxReasoningEffortIndex(
  provider: string,
  model: string,
  supportsReasoning: boolean,
  effortWire?: string,
  caps?: ModelCapabilities
): number {
  if (!supportsReasoning) {
    return 0
  }

  // Explicit supported max from caps if provided
  const explicitMax = (caps as { max_effort?: string } | undefined)?.max_effort

  if (typeof explicitMax === 'string') {
    const idx = EFFORTS.findIndex(e => e.id === explicitMax.toLowerCase())

    if (idx !== -1) {
      return idx
    }
  }

  const normModel = (model || '').toLowerCase()
  const normProv = (provider || '').toLowerCase()

  // Wire clamping returned by the gateway route
  if (effortWire) {
    const normWire = effortWire.toLowerCase()

    if (normWire === 'minimal') {
      return 0
    }

    if (normWire === 'low') {
      return 1
    }

    if (normWire === 'medium') {
      return 2
    }

    if (normWire === 'high' || normWire === 'xhigh') {
      return 3
    }

    if (normWire === 'max' || normWire === 'ultra') {
      return 4
    }
  }

  // Known bounded thinking models that top out at High (index 3)
  if (
    normModel.includes('claude-3-7') ||
    normModel.includes('claude-sonnet-4') ||
    normModel.includes('grok') ||
    normModel.includes('kimi-k2') ||
    normModel.includes('solar') ||
    normModel.includes('nebius') ||
    normModel.includes('tokenhub') ||
    normProv.includes('xai') ||
    normProv.includes('anthropic')
  ) {
    return 3
  }

  return 4
}

/**
 * Effort notches: five segments, one per level, filled up to the active one in
 * that level's color. Segments past the model's ceiling are locked. With
 * thinking paused nothing is filled; picking a segment turns it back on.
 */
function EffortNotches({
  label,
  effort,
  maxEffortIdx,
  onSetEffort,
  thinkingOn
}: {
  label: string
  effort: string
  maxEffortIdx: number
  onSetEffort: (value: string) => void
  thinkingOn: boolean
}) {
  const activeIdx = thinkingOn ? Math.min(effortIndex(effort), maxEffortIdx) : -1
  const active = activeIdx >= 0 ? EFFORTS[activeIdx] : null

  return (
    <div className="engine-effort" style={{ ['--effort-color' as string]: active?.color ?? 'var(--aro-ink-4)' }}>
      <div className="engine-effort-head">
        <span className="engine-label">{label}</span>
        <span className="engine-effort-value">{active ? active.label : '—'}</span>
      </div>
      <div aria-label={label} className="engine-notches" role="radiogroup">
        {EFFORTS.map((level, idx) => (
          <button
            aria-checked={idx === activeIdx}
            aria-label={level.label}
            className="engine-notch"
            data-filled={idx <= activeIdx ? '' : undefined}
            data-locked={idx > maxEffortIdx ? '' : undefined}
            disabled={idx > maxEffortIdx}
            key={level.id}
            onClick={() => onSetEffort(level.id)}
            role="radio"
            type="button"
          >
            <span className="engine-notch-label">{level.short}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Index (0..4) of an effort level in EFFORTS; unknown values read as Medium. */
export function effortIndex(effort: string): number {
  return effort === 'minimal'
    ? 0
    : effort === 'low'
      ? 1
      : effort === 'high' || effort === 'xhigh'
        ? 3
        : effort === 'max' || effort === 'ultra'
          ? 4
          : 2
}

/**
 * The Aro model menu ("engine card"): the running model on top, its tuning
 * (effort notches, thinking, fast) right below, and the live catalog always
 * open underneath, so a model switch is one click.
 */
export function AroModelMenuPanel({ children, ...props }: ModelMenuHostProps & { children?: ReactNode }) {
  const { t } = useI18n()
  const copy = t.shell.modelOptions
  const { controller, defaultEffort, modelOptions } = useModelMenuController(props)
  const closeParentMenu = useContext(ModelMenuCloseContext)
  const { effort, effortWire, fast, model, provider } = controller.current

  const caps = currentModelCapabilities(modelOptions.data, provider, model)
  const supportsReasoning = checkModelSupportsReasoning(model, caps)
  const canDisableReasoning = caps?.can_disable_reasoning ?? undefined

  const effortValue = resolveReasoningEffort(effort, defaultEffort)
  const thinkingOn = isThinkingEnabled(effort, defaultEffort)
  const showThinkingToggle = supportsReasoning && canDisableReasoning !== false
  const maxEffortIdx = resolveMaxReasoningEffortIndex(provider, model, supportsReasoning, effortWire, caps)

  const fastControl = useMemo(
    () =>
      model
        ? resolveFastControl(
            model,
            modelOptions.data?.providers?.find(p => catalogProviderMatches(p, provider))?.models ?? [],
            caps?.fast ?? false,
            fast
          )
        : null,
    [model, modelOptions.data, provider, caps?.fast, fast]
  )

  const effectiveFastControl = fastControl ?? { kind: 'none' as const }

  const row = { isActive: true, model, provider }

  const setFast = (enabled: boolean) => {
    if (effectiveFastControl.kind === 'variant') {
      controller.setOptions({ fast: enabled }, row)
      void controller.select(enabled ? effectiveFastControl.fastId : effectiveFastControl.baseId, provider)
    } else if (effectiveFastControl.kind === 'param') {
      controller.setOptions({ fast: enabled }, row)
    }
  }

  if (!model) {
    return <div className="px-3 py-3 text-aro-sm text-aro-ink-3">{copy.noOptions}</div>
  }

  const monogram =
    providerDisplayName(provider || '')
      .trim()
      .charAt(0)
      .toUpperCase() || 'A'

  const isLocalProvider = provider?.toLowerCase().includes('local') || provider?.toLowerCase().includes('ollama')

  return (
    <div data-aro-engine="" data-aro-model-menu="">
      {/* Head: what is running now. The catalog below is always open, so
          switching model is one click and tuning stays in view. */}
      <div className="model-menu-head" data-testid="aro-model-head">
        <span className="engine-monogram">{monogram}</span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate text-aro-sm font-medium text-aro-ink">{model}</span>
          <span className="block truncate text-aro-xs text-aro-ink-4">
            {providerDisplayName(provider || '')} · {isLocalProvider ? 'on-device' : 'cloud'}
          </span>
        </span>
      </div>

      <div className="engine-tuning">
        {supportsReasoning ? (
          <EffortNotches
            effort={effortValue}
            label={copy.effort}
            maxEffortIdx={maxEffortIdx}
            onSetEffort={value => controller.setOptions({ effort: value }, row)}
            thinkingOn={thinkingOn}
          />
        ) : (
          <div className="engine-direct">{t.aroUi.directResponseModel}</div>
        )}
        {(showThinkingToggle || effectiveFastControl.kind !== 'none') && (
          <div className="engine-switches">
            {showThinkingToggle ? (
              <span className="engine-switch">
                <IconBrain className="text-aro-plum" size={12} />
                <span>{copy.thinking}</span>
                <Toggle
                  aria-label={t.aroUi.toggleThinking}
                  checked={thinkingOn}
                  onChange={() =>
                    controller.setOptions({ effort: thinkingOn ? 'none' : effortValue || defaultEffort }, row)
                  }
                  size="sm"
                />
              </span>
            ) : null}
            {effectiveFastControl.kind !== 'none' && (
              <span className="engine-switch">
                <IconBolt className="text-aro-amber" size={12} />
                <span>{copy.fast}</span>
                <Toggle aria-label={copy.fast} checked={effectiveFastControl.on} onChange={setFast} size="sm" />
              </span>
            )}
          </div>
        )}
      </div>

      <div className="model-menu-list max-h-[340px] overflow-y-auto overflow-x-visible px-0.5 pb-1 pt-0.5">
        <ModelMenuCloseContext.Provider value={closeParentMenu}>{children}</ModelMenuCloseContext.Provider>
      </div>
    </div>
  )
}
