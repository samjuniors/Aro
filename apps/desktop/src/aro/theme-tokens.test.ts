/** Contract: every OLYQA theme in tokens.css defines the full surface/ink/signal token vocabulary. */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const DESKTOP_CSS = resolve(dirname(fileURLToPath(import.meta.url)), './tokens.css')

const THEMES = ['obsidian', 'daylight', 'nord', 'ember', 'paper', 'ink'] as const

const REQUIRED = [
  '--aro-void',
  '--aro-sunken',
  '--aro-bg',
  '--aro-raise',
  '--aro-hover',
  '--aro-overlay',
  '--aro-well',
  '--aro-code',
  '--aro-track',
  '--aro-line',
  '--aro-line-soft',
  '--aro-line-strong',
  '--aro-ink',
  '--aro-ink-2',
  '--aro-ink-3',
  '--aro-ink-4',
  '--aro-iris',
  '--aro-iris-soft',
  '--aro-iris-deep',
  '--aro-on-iris',
  '--aro-cyan',
  '--aro-mint',
  '--aro-amber',
  '--aro-rose',
  '--aro-sky',
  '--aro-plum',
  '--aro-shadow-a',
  '--aro-shadow-b',
  '--aro-shadow-c',
  '--aro-shadow-d'
]

function themeTokens(css: string, theme: string): Set<string> {
  const body = css.match(new RegExp(`html\\[data-theme=["']${theme}["']\\][^{]*\\{([^}]*)\\}`, 'm'))?.[1] ?? ''

  return new Set([...body.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]))
}

describe('theme tokens', () => {
  const css = readFileSync(DESKTOP_CSS, 'utf8')

  it.each(THEMES)('theme "%s" defines every token', theme => {
    const tokens = themeTokens(css, theme)

    expect(REQUIRED.filter(token => !tokens.has(token))).toEqual([])
  })
})
