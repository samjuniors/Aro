import { describe, expect, it } from 'vitest'

import { cleanSuggestion } from './next-step'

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
