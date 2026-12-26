import { describe, expect, it } from 'vitest'

import { ladderIndex, thinkingLadder } from './thinking-ladder'

const base = { canDisable: true, maxIdx: 4, supportsReasoning: true }

describe('thinkingLadder', () => {
  it('gives each family its own levels', () => {
    expect(thinkingLadder({ ...base, model: 'claude-opus-4-8', provider: 'anthropic' })).toEqual([
      'none',
      'low',
      'medium',
      'high',
      'xhigh',
      'max'
    ])
    expect(thinkingLadder({ ...base, model: 'claude-sonnet-4-6', provider: 'anthropic' })).toEqual([
      'none',
      'low',
      'medium',
      'high',
      'max'
    ])
    expect(thinkingLadder({ ...base, model: 'claude-sonnet-4-5', provider: 'anthropic' })).toEqual([
      'none',
      'low',
      'medium',
      'high',
      'xhigh'
    ])
    expect(thinkingLadder({ ...base, canDisable: false, model: 'gpt-5-codex', provider: 'openai-codex' })).toEqual([
      'minimal',
      'low',
      'medium',
      'high',
      'xhigh'
    ])
    expect(thinkingLadder({ ...base, maxIdx: 3, model: 'grok-4', provider: 'xai' })).toEqual([
      'none',
      'minimal',
      'low',
      'medium',
      'high'
    ])
  })

  it('is empty for a model without reasoning', () => {
    expect(thinkingLadder({ ...base, model: 'qwen', provider: 'local', supportsReasoning: false })).toEqual([])
  })
})

describe('ladderIndex', () => {
  const ladder = thinkingLadder({ ...base, model: 'claude-sonnet-4-6', provider: 'anthropic' })

  it('finds exact stops and falls back to the nearest weaker one', () => {
    expect(ladderIndex(ladder, 'high')).toBe(3)
    expect(ladderIndex(ladder, 'none')).toBe(0)
    expect(ladderIndex(ladder, 'xhigh')).toBe(3)
    expect(ladderIndex(ladder, 'ultra')).toBe(4)
    expect(ladderIndex(ladder, 'minimal')).toBe(1)
  })
})
