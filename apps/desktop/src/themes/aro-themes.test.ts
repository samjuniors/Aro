import { describe, expect, it } from 'vitest'

import { ARO_THEME_NAMES, BUILTIN_THEMES, isAroTheme } from './presets'

describe('OLYQA theme curation', () => {
  it('every curated OLYQA theme exists as a built-in, so a saved choice always resolves', () => {
    for (const name of ARO_THEME_NAMES) {
      expect(BUILTIN_THEMES[name], name).toBeDefined()
    }
  })

  it('treats every other built-in as a community theme that stays resolvable by name', () => {
    const community = Object.keys(BUILTIN_THEMES).filter(name => !isAroTheme(name))

    expect(community.length).toBeGreaterThan(0)
    expect(community.every(name => BUILTIN_THEMES[name])).toBe(true)
  })
})
