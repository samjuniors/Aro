import type { ModelCapabilities, ModelOptionProvider } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { type ReactNode, useContext, useMemo, useState } from 'react'

import { Toggle } from '@/aro/ui'
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { catalogProviderMatches, currentModelCapabilities } from '@/lib/model-options'
import { modelDisplayParts, providerDisplayName } from '@/lib/model-status-label'
import { isThinkingEnabled, resolveReasoningEffort } from '@/lib/reasoning-effort'
import { ladderIndex, thinkingLadder } from '@/lib/thinking-ladder'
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

function BarsGlyph({ level }: { level: number }) {
  return (
    <svg aria-hidden="true" className="aro-think-bars" height="12" viewBox="0 0 14 12" width="14">
      <rect fill="currentColor" height="4" opacity={level >= 1 ? 1 : 0.3} rx="1" width="3" x="1" y="8" />
      <rect fill="currentColor" height="8" opacity={level >= 2 ? 1 : 0.3} rx="1" width="3" x="5.5" y="4" />
      <rect fill="currentColor" height="12" opacity={level >= 3 ? 1 : 0.3} rx="1" width="3" x="10" y="0" />
    </svg>
  )
}

/**
 * Thinking on the composer: one small pill naming the level, opening a slider
 * whose stops are the levels this model really has (Claude Low to Max, OpenAI
 * Minimal to XHigh). Hidden for models that don't reason.
 */
export function AroThinkingSwitch(props: ModelMenuHostProps) {
  const { t } = useI18n()
  const c = t.aroCompose
  const engine = useAroEngine(props)
  const { model, provider } = engine.controller.current

  const ladder = thinkingLadder({
    canDisable: engine.canDisableReasoning,
    maxIdx: engine.maxEffortIdx,
    model,
    provider,
    supportsReasoning: engine.supportsReasoning
  })

  if (!model || ladder.length === 0) {
    return null
  }

  const idx = ladderIndex(ladder, engine.thinkingOn ? engine.effortValue : 'none')
  const stop = ladder[idx]
  const firstOn = ladder[0] === 'none' ? 1 : 0
  const strength = stop === 'none' ? 0 : Math.ceil(((idx - firstOn + 1) / (ladder.length - firstOn)) * 3)

  return (
    <Popover>
      <Tip label={c.thinking}>
        <PopoverTrigger asChild>
          <button
            aria-label={c.thinkingLabel(c.levels[stop])}
            className="aro-think-pill"
            data-aro-thinking=""
            type="button"
          >
            <BarsGlyph level={strength} />
            <span>{c.levels[stop]}</span>
          </button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="end" className="aro-think-pop w-[320px] p-3.5" side="top" sideOffset={8}>
        <div className="aro-think-head">
          <span className="aro-think-title">{c.thinking}</span>
          <span className="aro-think-model">{modelDisplayParts(model).name}</span>
          <span className="aro-think-value">{c.levels[stop]}</span>
        </div>
        <Slider
          aria-label={c.thinking}
          aria-valuetext={c.levels[stop]}
          className="aro-think-range w-full"
          max={ladder.length - 1}
          min={0}
          onChange={event => engine.setEffort(ladder[Number(event.currentTarget.value)])}
          step={1}
          value={idx}
        />
        <div className="aro-think-ticks">
          {ladder.map((s, i) => (
            <button
              aria-pressed={i === idx}
              className="aro-think-tick"
              key={s}
              onClick={() => engine.setEffort(s)}
              type="button"
            >
              {c.levels[s]}
            </button>
          ))}
        </div>
        <p className="aro-think-hint">{c.levelHints[stop]}</p>
        {engine.fastControl.kind !== 'none' ? (
          <div className="aro-think-fast">
            <span className="min-w-0 flex-1">
              <span className="aro-think-item-title">{c.fast}</span>
              <span className="aro-think-item-hint">{c.fastHint}</span>
            </span>
            <Toggle aria-label={c.fast} checked={engine.fastControl.on} onChange={engine.setFast} size="sm" />
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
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

function CheckGlyph() {
  return (
    <svg aria-hidden="true" className="aro-pick-check" height="14" viewBox="0 0 14 14" width="14">
      <path
        d="M3 7.5 5.8 10 11 4"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  )
}

function ModelRowButton({ current, onPick, row }: { current: boolean; onPick: (row: PickRow) => void; row: PickRow }) {
  const { t } = useI18n()
  const c = t.aroCompose
  const local = isLocalProvider(row.provider)
  const family = { fastId: null, id: row.model }
  const { name, tag } = modelDisplayParts(row.model)

  return (
    <DropdownMenuItem
      className="aro-pick-row"
      data-current={current ? '' : undefined}
      data-local={local ? '' : undefined}
      onSelect={() => onPick(row)}
      title={providerDisplayName(row.provider.name)}
    >
      <span className="aro-pick-name flex-1">
        {name}
        {tag ? <span className="aro-pick-tag">{tag}</span> : null}
      </span>
      {isModelFree(family, row.provider) ? <span className="aro-pick-price">{c.free}</span> : null}
      {current ? <CheckGlyph /> : null}
    </DropdownMenuItem>
  )
}

/**
 * The OLYQA model picker: a short list of the models you actually use (current,
 * recent, starred), each with a plain job label, and a search over every
 * connected model. The full catalog (downloads, custom ids, editing the list)
 * is one step away under "All providers and models".
 */
export function AroModelMenuPanel({ children, ...props }: ModelMenuHostProps & { children?: ReactNode }) {
  const { t } = useI18n()
  const c = t.aroCompose
  const engine = useAroEngine(props)
  const { controller, defaultEffort, modelOptions } = engine
  const closeParentMenu = useContext(ModelMenuCloseContext)
  const recents = useStore($recentModels)
  const favorites = useStore($favoriteModels)
  const [view, setView] = useState<'all' | 'quick'>('quick')
  const { model, provider } = controller.current
  const providers = useMemo(() => modelOptions.data?.providers ?? [], [modelOptions.data])

  const allRows = useMemo(
    () =>
      providers.flatMap(p =>
        collapseModelFamilies(p.models ?? []).map(f => ({
          key: modelVisibilityKey(p.slug, f.id),
          model: f.id,
          provider: p
        }))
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

  const ladder = thinkingLadder({
    canDisable: engine.canDisableReasoning,
    maxIdx: engine.maxEffortIdx,
    model,
    provider,
    supportsReasoning: engine.supportsReasoning
  })

  const stop = ladder.length ? ladder[ladderIndex(ladder, engine.thinkingOn ? engine.effortValue : 'none')] : null

  // Claude-style: the models you use with a check on the current one, then Effort and More models.
  return (
    <div data-aro-model-menu="" data-view="quick">
      <div className="aro-pick-label">{c.modelHeading}</div>
      <div aria-label={c.modelHeading} role="menu">
        <div className="aro-pick-list">
          {shortList.map(row => (
            <ModelRowButton current={isCurrent(row)} key={row.key} onPick={pick} row={row} />
          ))}
        </div>
        {stop ? (
          <>
            <div aria-hidden className="aro-pick-rule" />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="aro-pick-all">
                <span className="flex-1">{c.effort}</span>
                <span className="aro-pick-value">{c.levels[stop]}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="aro-pick-pop min-w-[180px] p-1">
                {ladder.map(level => (
                  <DropdownMenuItem
                    className="aro-pick-row"
                    data-current={level === stop ? '' : undefined}
                    key={level}
                    onSelect={event => {
                      event.preventDefault()
                      engine.setEffort(level)
                    }}
                  >
                    <span className="aro-pick-name flex-1">{c.levels[level]}</span>
                    {level === stop ? <CheckGlyph /> : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        ) : null}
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
      {engine.fastControl.kind !== 'none' ? (
        <>
          <div aria-hidden className="aro-pick-rule" />
          <div className="aro-think-fast px-2.5 py-1.5">
            <span className="min-w-0 flex-1">
              <span className="aro-think-item-title">{c.fast}</span>
              <span className="aro-think-item-hint">{c.fastHint}</span>
            </span>
            <Toggle aria-label={c.fast} checked={engine.fastControl.on} onChange={engine.setFast} size="sm" />
          </div>
        </>
      ) : null}
    </div>
  )
}
