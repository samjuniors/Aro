import { describe, expect, it, vi } from 'vitest'

const oneShot = vi.hoisted(() => ({ resolve: [] as ((text: string) => void)[] }))

vi.mock('@/lib/oneshot', () => ({
  requestOneShot: () => new Promise<string>(resolve => oneShot.resolve.push(resolve))
}))

import { $nextSteps, cleanSuggestion, clearNextStep, requestNextStep } from './next-step'

describe('cleanSuggestion', () => {
  it('keeps one short plain line', () => {
    expect(cleanSuggestion('"Run the tests and commit"\nextra')).toBe('Run the tests and commit')
    expect(cleanSuggestion('\n- Open a draft PR')).toBe('Open a draft PR')
  })

  it('drops NONE, empty and overlong answers', () => {
    expect(cleanSuggestion('NONE')).toBe('')
    expect(cleanSuggestion('  ')).toBe('')
    expect(cleanSuggestion('x'.repeat(91))).toBe('')
  })
})

describe('requestNextStep', () => {
  it('drops an answer that arrives after the next turn started', async () => {
    const pending = requestNextStep('s1', 'fix it', 'done')
    clearNextStep('s1')
    oneShot.resolve.shift()!('Run the tests')
    await pending
    expect($nextSteps.get().s1 ?? '').toBe('')
  })

  it('keeps one session’s answer when another session asks too', async () => {
    const a = requestNextStep('a', 'x', 'y')
    const b = requestNextStep('b', 'x', 'y')
    oneShot.resolve.shift()!('Open a PR')
    oneShot.resolve.shift()!('Ship it')
    await Promise.all([a, b])
    expect($nextSteps.get().a).toBe('Open a PR')
    expect($nextSteps.get().b).toBe('Ship it')
  })
})
