import type { ReasoningEffort } from '@hermes/shared'

/** One stop on the composer's thinking slider: `none` turns thinking off. */
export type ThinkingStop = 'none' | ReasoningEffort

// Mirrors agent/anthropic_adapter.py: these Claude families take budget thinking
// (no `max`), and the 4.6 adaptive family has no `xhigh`.
const LEGACY_CLAUDE = [
  'claude-3',
  'claude-opus-4-0',
  'claude-opus-4.0',
  'claude-opus-4-1',
  'claude-opus-4.1',
  'claude-sonnet-4-0',
  'claude-sonnet-4.0',
  'claude-opus-4-2025',
  'claude-sonnet-4-2025',
  'claude-opus-4-5',
  'claude-opus-4.5',
  'claude-sonnet-4-5',
  'claude-sonnet-4.5',
  'claude-haiku-4-5',
  'claude-haiku-4.5'
]

const NO_XHIGH_CLAUDE = ['claude-opus-4-6', 'claude-opus-4.6', 'claude-sonnet-4-6', 'claude-sonnet-4.6']

const GENERIC: ReasoningEffort[] = ['minimal', 'low', 'medium', 'high', 'max']

function isOpenAiModel(provider: string, model: string): boolean {
  return /^(openai|openai-codex|codex)$/.test(provider) || /^(gpt-|o\d|codex)/.test(model)
}

/**
 * The levels a model really offers, weakest first, as the slider's stops.
 * Claude: Low → Max (XHigh on Opus 4.7 and later). OpenAI: Minimal → XHigh.
 * Anything else: Minimal up to the model's known ceiling (`maxIdx`, 0..4).
 * Returns [] for a model without reasoning, so the control hides.
 */
export function thinkingLadder(opts: {
  canDisable: boolean
  maxIdx: number
  model: string
  provider: string
  supportsReasoning: boolean
}): ThinkingStop[] {
  if (!opts.supportsReasoning) {
    return []
  }

  const model = opts.model.toLowerCase()
  const provider = opts.provider.toLowerCase()
  const has = (list: string[]) => list.some(s => model.includes(s))

  const levels: ReasoningEffort[] = model.includes('claude')
    ? has(LEGACY_CLAUDE)
      ? ['low', 'medium', 'high', 'xhigh']
      : has(NO_XHIGH_CLAUDE)
        ? ['low', 'medium', 'high', 'max']
        : ['low', 'medium', 'high', 'xhigh', 'max']
    : isOpenAiModel(provider, model)
      ? ['minimal', 'low', 'medium', 'high', 'xhigh']
      : GENERIC.slice(0, Math.max(1, opts.maxIdx + 1))

  return opts.canDisable ? ['none', ...levels] : levels
}

/** The stop the slider should sit on for a stored effort: exact, else the nearest weaker one. */
export function ladderIndex(ladder: ThinkingStop[], effort: string): number {
  const exact = ladder.indexOf(effort as ThinkingStop)

  if (exact !== -1) {
    return exact
  }

  const order: string[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']
  const rank = order.indexOf(effort === 'ultra' ? 'max' : effort)
  let best = ladder.findIndex(s => s !== 'none')

  ladder.forEach((stop, i) => {
    if (stop !== 'none' && order.indexOf(stop) <= rank) {
      best = i
    }
  })

  return Math.max(0, best)
}
