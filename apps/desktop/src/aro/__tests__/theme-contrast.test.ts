import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

// WCAG contrast ratchet for the six OLYQA palettes in `tokens.css` (DESIGN.md 3.4:
// text 4.5:1, UI boundaries and status marks 3:1). Token values are never edited
// in place (DESIGN.md 3), so today's shortfalls are recorded in KNOWN with the
// ratio they have now. The test fails when:
//   - a pair is below its threshold and not listed (a new regression),
//   - a listed pair gets worse than its recorded ratio, or
//   - a listed pair now passes (delete it so the list only shrinks).

const CSS = readFileSync(resolve(__dirname, '../tokens.css'), 'utf8')

const PAIRS: ReadonlyArray<readonly [fg: string, bg: string, min: number]> = [
  ['aro-ink', 'aro-bg', 4.5],
  ['aro-ink-2', 'aro-bg', 4.5],
  ['aro-ink-3', 'aro-bg', 4.5],
  ['aro-ink-4', 'aro-bg', 3],
  ['aro-ink', 'aro-raise', 4.5],
  ['aro-ink-2', 'aro-raise', 4.5],
  ['aro-ink-3', 'aro-raise', 4.5],
  ['aro-on-iris', 'aro-iris', 4.5],
  ['aro-iris-soft', 'aro-bg', 4.5],
  ['aro-cyan', 'aro-bg', 3],
  ['aro-mint', 'aro-bg', 3],
  ['aro-amber', 'aro-bg', 3],
  ['aro-rose', 'aro-bg', 3],
  ['aro-sky', 'aro-bg', 3]
]

/** `theme|fg|bg` -> the ratio it has today (floored to 2 decimals). */
const KNOWN: Record<string, number> = {
  'obsidian|aro-ink-4|aro-bg': 2.65,
  'obsidian|aro-ink-3|aro-raise': 4.37,
  'obsidian|aro-on-iris|aro-iris': 3.89,
  'daylight|aro-ink-4|aro-bg': 2.59,
  'daylight|aro-ink-3|aro-raise': 4.49,
  'nord|aro-ink-3|aro-bg': 4.49,
  'nord|aro-ink-4|aro-bg': 2.69,
  'nord|aro-ink-3|aro-raise': 4.0,
  'ember|aro-ink-4|aro-bg': 2.62,
  'paper|aro-ink-3|aro-bg': 4.45,
  'paper|aro-ink-4|aro-bg': 2.55,
  'paper|aro-ink-3|aro-raise': 4.18,
  'paper|aro-on-iris|aro-iris': 4.25,
  'ink|aro-ink-4|aro-bg': 2.95,
  'ink|aro-ink-3|aro-raise': 4.43
}

const TOLERANCE = 0.005

function themes(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}

  for (const block of CSS.matchAll(/html\[data-theme='(\w+)'\],\s*\[data-theme='\w+'\]\s*\{([\s\S]*?)\n\}/g)) {
    const vars: Record<string, string> = {}

    for (const decl of block[2]!.matchAll(/--(aro-[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
      vars[decl[1]!] = decl[2]!
    }

    out[block[1]!] = vars
  }

  return out
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)

  return (hi! + 0.05) / (lo! + 0.05)
}

// The added AA tokens are the fix path for KNOWN above. They allow no shortfalls.
const AA_PAIRS: ReadonlyArray<readonly [fg: string, bg: string, min: number]> = [
  ['aro-ink-3-aa', 'aro-bg', 4.5],
  ['aro-ink-3-aa', 'aro-raise', 4.5],
  ['aro-ink-3-aa', 'aro-hover', 4.5],
  ['aro-ink-4-aa', 'aro-bg', 3],
  ['aro-ink-4-aa', 'aro-raise', 3],
  ['aro-on-iris', 'aro-iris-solid', 4.5]
]

describe('OLYQA palette contrast', () => {
  const all = themes()

  it('finds the six palettes', () => {
    expect(Object.keys(all).sort()).toEqual(['daylight', 'ember', 'ink', 'nord', 'obsidian', 'paper'])
  })

  it('AA text tokens meet their thresholds in every palette', () => {
    const problems: string[] = []

    for (const [theme, vars] of Object.entries(all)) {
      for (const [fg, bg, min] of AA_PAIRS) {
        if (!vars[fg] || !vars[bg]) {
          problems.push(`${theme}: missing ${vars[fg] ? bg : fg}`)

          continue
        }

        const value = ratio(vars[fg], vars[bg])

        if (value < min) {
          problems.push(`${theme}|${fg}|${bg}: ${value.toFixed(2)} < ${min}`)
        }
      }
    }

    expect(problems).toEqual([])
  })

  it('every palette file that overrides ink-3 also defines its AA twin', () => {
    // The six tokens.css themes sit under an obsidian :root default, so a palette
    // that overrides ink-3 but not ink-3-aa silently inherits obsidian's value
    // (this made light codex tertiary text 3.2:1 before it was caught live).
    const files = ['../codex-theme.css', '../charcoal.css']

    for (const file of files) {
      const text = readFileSync(resolve(__dirname, file), 'utf8')

      expect(text.match(/--aro-ink-3:/g)?.length ?? 0, file).toBe(text.match(/--aro-ink-3-aa:/g)?.length ?? 0)

      // Same trap for the on-tint foregrounds: every block that sets one sets all seven.
      const fgCounts = ['amber', 'mint', 'rose', 'cyan', 'sky', 'iris', 'plum'].map(
        name => text.match(new RegExp(`--aro-${name}-fg:`, 'g'))?.length ?? 0
      )

      expect(new Set(fgCounts).size, `${file}: ${fgCounts.join(',')}`).toBe(1)
    }
  })

  it('status foregrounds read on their own tint and on the background', () => {
    const mixOver = (fg: string, bg: string, pct: number) => {
      const c = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16)
      const out = [1, 3, 5].map(i => Math.round(c(bg, i) + (c(fg, i) - c(bg, i)) * pct))

      return `#${out.map(v => v.toString(16).padStart(2, '0')).join('')}`
    }

    const problems: string[] = []

    for (const [theme, vars] of Object.entries(all)) {
      for (const [name, pct] of [
        ['amber', 0.13],
        ['mint', 0.12],
        ['rose', 0.12],
        ['cyan', 0.12],
        ['sky', 0.12],
        ['iris', 0.14],
        ['plum', 0.12]
      ] as const) {
        const fg = vars[`aro-${name}-fg`]

        if (!fg) {
          problems.push(`${theme}: missing aro-${name}-fg`)

          continue
        }

        const tint = mixOver(vars[`aro-${name}`]!, vars['aro-bg']!, pct)

        for (const [label, bg] of [
          ['tint', tint],
          ['bg', vars['aro-bg']!]
        ] as const) {
          const value = ratio(fg, bg)

          if (value < 4.5) {
            problems.push(`${theme}|${name}-fg on ${label}: ${value.toFixed(2)} < 4.5`)
          }
        }
      }
    }

    expect(problems).toEqual([])
  })

  it('has no new shortfall, no worsening, and no stale allowance', () => {
    const problems: string[] = []

    for (const [theme, vars] of Object.entries(all)) {
      for (const [fg, bg, min] of PAIRS) {
        if (!vars[fg] || !vars[bg]) {
          continue
        }

        const value = ratio(vars[fg], vars[bg])
        const key = `${theme}|${fg}|${bg}`
        const known = KNOWN[key]

        if (value < min) {
          if (known === undefined) {
            problems.push(`${key}: ${value.toFixed(2)} < ${min} (new shortfall)`)
          } else if (value + TOLERANCE < known) {
            problems.push(`${key}: ${value.toFixed(2)} is worse than the recorded ${known}`)
          }
        } else if (known !== undefined) {
          problems.push(`${key}: now ${value.toFixed(2)} passes ${min}; remove it from KNOWN`)
        }
      }
    }

    expect(problems).toEqual([])
  })
})
