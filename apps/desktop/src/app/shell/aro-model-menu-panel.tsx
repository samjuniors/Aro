import type { ModelCapabilities, ModelOptionProvider } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { type ReactNode, useContext, useMemo, useState } from 'react'

import { Toggle } from '@/aro/ui'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSearch,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { catalogProviderMatches, currentModelCapabilities } from '@/lib/model-options'
import { modelDisplayParts, providerDisplayName } from '@/lib/model-status-label'
import { isThinkingEnabled, resolveReasoningEffort } from '@/lib/reasoning-effort'
import { foldIncludes } from '@/lib/text'
import { $favoriteModels } from '@/store/favorite-models'
import { collapseModelFamilies, modelVisibilityKey } from '@/store/model-visibility'
import { $recentModels } from '@/store/recent-models'

import { isModelFree, LOCAL_PROVIDER_SLUG } from './model-catalog-menu'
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


/** Live engine state for one surface: the model's reasoning range and the writes that tune it. */
function useAroEngine(props: ModelMenuHostProps) {
  const hook = useModelMenuController(props)
  const { controller, defaultEffort, modelOptions } = hook
  const { effort, effortWire, fast, model, provider } = controller.current
  const caps = currentModelCapabilities(modelOptions.data, provider, model)
  const supportsReasoning = checkModelSupportsReasoning(model, caps)
  const maxEffortIdx = resolveMaxReasoningEffortIndex(provider, model, supportsReasoning, effortWire, caps)
  const row = { isActive: true, model, provider }

  const fastControl = useMemo(
    () =>
      model
        ? resolveFastControl(
            model,
            modelOptions.data?.providers?.find(p => catalogProviderMatches(p, provider))?.models ?? [],
            caps?.fast ?? false,
            fast
          )
        : ({ kind: 'none' } as const),
    [model, modelOptions.data, provider, caps?.fast, fast]
  )

  const setFast = (enabled: boolean) => {
    controller.setOptions({ fast: enabled }, row)

    if (fastControl.kind === 'variant') {
      void controller.select(enabled ? fastControl.fastId : fastControl.baseId, provider)
    }
  }

  return {
    ...hook,
    canDisableReasoning: caps?.can_disable_reasoning !== false,
    effortValue: resolveReasoningEffort(effort, defaultEffort),
    fastControl,
    maxEffortIdx,
    setEffort: (value: string) => controller.setOptions({ effort: value }, row),
    setFast,
    supportsReasoning,
    thinkingOn: isThinkingEnabled(effort, defaultEffort)
  }
}

/** The three everyday thinking levels and the effort each one sends. */
const THINKING_MODES = [
  { effort: 'low', id: 'quick', idx: 1 },
  { effort: 'medium', id: 'balanced', idx: 2 },
  { effort: 'high', id: 'deep', idx: 3 }
] as const

function BarsGlyph({ level }: { level: number }) {
  return (
    <svg aria-hidden="true" className="aro-think-bars" height="12" viewBox="0 0 14 12" width="14">
      <rect fill="currentColor" height="4" rx="1" width="3" x="1" y="8" />
      <rect fill="currentColor" height="8" opacity={level >= 2 ? 1 : 0.3} rx="1" width="3" x="5.5" y="4" />
      <rect fill="currentColor" height="12" opacity={level >= 3 ? 1 : 0.3} rx="1" width="3" x="10" y="0" />
    </svg>
  )
}

/**
 * Thinking on the composer itself: Quick, Balanced and Deep as one segmented
 * control, one click each. Rarer settings (thinking off, Max, fast mode) sit
 * behind the small "more" button so the row stays three words long.
 */
export function AroThinkingSwitch(props: ModelMenuHostProps) {
  const { t } = useI18n()
  const c = t.aroCompose
  const engine = useAroEngine(props)
  const [moreOpen, setMoreOpen] = useState(false)

  if (!engine.controller.current.model || !engine.supportsReasoning) {
    return null
  }

  const activeIdx = engine.thinkingOn ? Math.min(effortIndex(engine.effortValue), engine.maxEffortIdx) : -1
  const extra = activeIdx === -1 ? c.thinkingOff : activeIdx === 0 ? EFFORTS[0].label : activeIdx === 4 ? c.max : ''
  const hints = { balanced: c.balancedHint, deep: c.deepHint, quick: c.quickHint }

  return (
    <div className="aro-think" data-aro-thinking="">
      <div aria-label={c.thinking} className="aro-think-track" role="radiogroup">
        {THINKING_MODES.map(mode => (
          <Tip key={mode.id} label={hints[mode.id]}>
            <button
              aria-checked={activeIdx === mode.idx}
              className="aro-think-seg"
              disabled={mode.idx > engine.maxEffortIdx}
              onClick={() => engine.setEffort(mode.effort)}
              role="radio"
              type="button"
            >
              <BarsGlyph level={mode.idx} />
              <span>{c[mode.id]}</span>
            </button>
          </Tip>
        ))}
      </div>
      <DropdownMenu onOpenChange={setMoreOpen} open={moreOpen}>
        <DropdownMenuTrigger asChild>
          <button
            aria-label={c.moreThinking}
            className="aro-think-more"
            data-active={extra ? '' : undefined}
            type="button"
          >
            {extra || (
              <svg aria-hidden="true" height="12" viewBox="0 0 14 12" width="14">
                <circle cx="2.5" cy="6" fill="currentColor" r="1.3" />
                <circle cx="7" cy="6" fill="currentColor" r="1.3" />
                <circle cx="11.5" cy="6" fill="currentColor" r="1.3" />
              </svg>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="aro-think-menu w-[260px] p-1.5" side="top" sideOffset={8}>
          {engine.canDisableReasoning ? (
            <DropdownMenuItem className="aro-think-item" onSelect={() => engine.setEffort('none')}>
              <span className="aro-think-item-title">{c.thinkingOff}</span>
              <span className="aro-think-item-hint">{c.thinkingOffHint}</span>
            </DropdownMenuItem>
          ) : null}
          {engine.maxEffortIdx >= 4 ? (
            <DropdownMenuItem className="aro-think-item" onSelect={() => engine.setEffort('ultra')}>
              <span className="aro-think-item-title">{c.max}</span>
              <span className="aro-think-item-hint">{c.maxHint}</span>
            </DropdownMenuItem>
          ) : null}
          {engine.fastControl.kind !== 'none' ? (
            <div className="aro-think-item" data-row="switch">
              <span className="min-w-0 flex-1">
                <span className="aro-think-item-title">{c.fast}</span>
                <span className="aro-think-item-hint">{c.fastHint}</span>
              </span>
              <Toggle aria-label={c.fast} checked={engine.fastControl.on} onChange={engine.setFast} size="sm" />
            </div>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

type ModelRole = keyof ReturnType<typeof useI18n>['t']['aroCompose']['roles']

function isLocalProvider(provider: ModelOptionProvider): boolean {
  const slug = provider.slug.toLowerCase()

  return slug === LOCAL_PROVIDER_SLUG || slug === 'ollama' || slug.includes('local') || provider.auth_type === 'local'
}

/** A one-line job for a model, read from its id. */
export function modelRole(model: string, local: boolean): ModelRole | null {
  const id = model.toLowerCase()

  if (local) {
    return 'local'
  }

  if (/opus|ultra|large|-max\b|\bpro\b|-pro/.test(id)) {
    return 'hardest'
  }

  if (/haiku|mini|nano|flash|lite|small|instant|-fast\b/.test(id)) {
    return 'fastest'
  }

  if (/reason|thinking|\br1\b|-r1|\bo[134]\b|qwq/.test(id)) {
    return 'reasoning'
  }

  if (/sonnet|medium|coder|codex|chat/.test(id)) {
    return 'everyday'
  }

  return null
}

interface PickRow {
  key: string
  model: string
  provider: ModelOptionProvider
}

function ModelRowButton({ current, onPick, row }: { current: boolean; onPick: (row: PickRow) => void; row: PickRow }) {
  const { t } = useI18n()
  const c = t.aroCompose
  const local = isLocalProvider(row.provider)
  const role = modelRole(row.model, local)
  const family = { fastId: null, id: row.model }
  const { name, tag } = modelDisplayParts(row.model)

  return (
    <DropdownMenuItem
      className="aro-pick-row"
      data-current={current ? '' : undefined}
      data-local={local ? '' : undefined}
      onSelect={() => onPick(row)}
    >
      <span aria-hidden className="aro-pick-dot" />
      <span className="aro-pick-text">
        <span className="aro-pick-name">
          {name}
          {tag ? <span className="aro-pick-tag">{tag}</span> : null}
        </span>
        <span className="aro-pick-role">{role ? c.roles[role] : providerDisplayName(row.provider.name)}</span>
      </span>
      {isModelFree(family, row.provider) ? <span className="aro-pick-price">{c.free}</span> : null}
    </DropdownMenuItem>
  )
}

/**
 * The Aro model picker: a short list of the models you actually use (current,
 * recent, starred), each with a plain job label, and a search over every
 * connected model. The full catalog (downloads, custom ids, editing the list)
 * is one step away under "All providers and models".
 */
export function AroModelMenuPanel({ children, ...props }: ModelMenuHostProps & { children?: ReactNode }) {
  const { t } = useI18n()
  const c = t.aroCompose
  const { controller, defaultEffort, modelOptions } = useModelMenuController(props)
  const closeParentMenu = useContext(ModelMenuCloseContext)
  const recents = useStore($recentModels)
  const favorites = useStore($favoriteModels)
  const [view, setView] = useState<'all' | 'quick'>('quick')
  const [query, setQuery] = useState('')
  const { model, provider } = controller.current
  const providers = useMemo(() => modelOptions.data?.providers ?? [], [modelOptions.data])

  const allRows = useMemo(
    () =>
      providers.flatMap(p =>
        collapseModelFamilies(p.models ?? []).map(f => ({ key: modelVisibilityKey(p.slug, f.id), model: f.id, provider: p }))
      ),
    [providers]
  )

  const shortList = useMemo(() => {
    const byKey = new Map(allRows.map(r => [r.key, r]))
    const currentProvider = providers.find(p => catalogProviderMatches(p, provider))

    const keys = [
      currentProvider && model ? modelVisibilityKey(currentProvider.slug, model) : '',
      ...recents,
      ...favorites,
      ...(currentProvider?.featured_models ?? currentProvider?.models ?? []).map(m =>
        modelVisibilityKey(currentProvider!.slug, m)
      )
    ]

    return [...new Set(keys)]
      .map(k => byKey.get(k))
      .filter((r): r is PickRow => !!r)
      .slice(0, 5)
  }, [allRows, favorites, model, provider, providers, recents])

  const results = useMemo(
    () =>
      query.trim()
        ? allRows
            .filter(r => foldIncludes(`${r.model} ${modelDisplayParts(r.model).name} ${r.provider.name}`, query))
            .slice(0, 8)
        : [],
    [allRows, query]
  )

  const pick = (row: PickRow) => {
    const caps = row.provider.capabilities?.[row.model]
    const preset = controller.presetFor(row.provider.slug, row.model)

    void Promise.resolve(controller.select(row.model, row.provider.slug)).then(ok => {
      if (ok === false) {
        return
      }

      controller.applyPreset(
        {
          effort: (caps?.reasoning ?? true) ? (preset.effort ?? defaultEffort) : undefined,
          fast: (caps?.fast ?? false) ? (preset.fast ?? false) : undefined
        },
        { model: row.model, provider: row.provider.slug }
      )
    })
    closeParentMenu()
  }

  const isCurrent = (row: PickRow) => row.model === model && catalogProviderMatches(row.provider, provider)

  if (view === 'all') {
    return (
      <div data-aro-model-menu="" data-view="all">
        <button className="aro-pick-back" onClick={() => setView('quick')} type="button">
          <svg aria-hidden="true" height="12" viewBox="0 0 12 12" width="12">
            <path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
          </svg>
          {c.back}
        </button>
        <div className="model-menu-list max-h-[380px] overflow-y-auto overflow-x-visible px-0.5 pb-1">
          <ModelMenuCloseContext.Provider value={closeParentMenu}>{children}</ModelMenuCloseContext.Provider>
        </div>
      </div>
    )
  }

  const rows = query.trim() ? results : shortList

  return (
    <div data-aro-model-menu="" data-view="quick">
      <DropdownMenuSearch
        aria-label={c.searchModels}
        className="aro-pick-search"
        onValueChange={setQuery}
        placeholder={c.searchModels}
        value={query}
      />
      {query.trim() ? null : <div className="aro-pick-label">{c.recent}</div>}
      {rows.length === 0 && query.trim() ? <div className="aro-pick-empty">{c.noMatches}</div> : null}
      <div aria-label={c.recent} className="aro-pick-list" role="menu">
        {rows.map(row => (
          <ModelRowButton current={isCurrent(row)} key={row.key} onPick={pick} row={row} />
        ))}
        <div aria-hidden className="aro-pick-rule" />
      <DropdownMenuItem
        className="aro-pick-all"
        onSelect={event => {
          event.preventDefault()
          setView('all')
        }}
      >
        <span>{c.allModels}</span>
        <svg aria-hidden="true" height="12" viewBox="0 0 12 12" width="12">
          <path d="M4.5 2.5 8 6 4.5 9.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
          </svg>
        </DropdownMenuItem>
      </div>
    </div>
  )
}
