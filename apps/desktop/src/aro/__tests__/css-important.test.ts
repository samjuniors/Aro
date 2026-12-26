import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

// Per-file ratchet for `!important` in renderer CSS: override-by-force is how the Codex/OLYQA layers
// fight host-theme.css, and each one makes the next harder to override. A file may never gain one;
// a drop must be recorded in css-important.baseline.json
// (`UPDATE_RATCHET=1 npx vitest run css-important`). Comments are not counted.

const SRC_ROOT = resolve(__dirname, '../..')
const BASELINE_PATH = resolve(__dirname, 'css-important.baseline.json')

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    if (['node_modules', 'dist', '__tests__', 'fonts'].includes(entry)) {
      return []
    }

    const full = join(dir, entry)

    return statSync(full).isDirectory() ? cssFiles(full) : entry.endsWith('.css') ? [full] : []
  })
}

function scan(): Record<string, number> {
  const out: Record<string, number> = {}

  for (const file of cssFiles(SRC_ROOT)) {
    const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const count = (text.match(/!important/g) ?? []).length

    if (count > 0) {
      out[file.slice(SRC_ROOT.length + 1).replace(/\\/g, '/')] = count
    }
  }

  return out
}

describe('css !important ratchet', () => {
  it('never grows, and the baseline never hides shrinkage', () => {
    const current = scan()
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as { files: Record<string, number> }
    const grew: string[] = []
    const shrank: string[] = []

    for (const path of new Set([...Object.keys(current), ...Object.keys(baseline.files)])) {
      const now = current[path] ?? 0
      const before = baseline.files[path] ?? 0

      if (now > before) {
        grew.push(`${path}: ${before} -> ${now}`)
      } else if (now < before) {
        shrank.push(`${path}: ${before} -> ${now}`)
      }
    }

    expect(grew, `!important grew (raise specificity or fix the cascade instead):\n${grew.join('\n')}`).toEqual([])

    if (shrank.length > 0 && process.env.UPDATE_RATCHET === '1') {
      writeFileSync(BASELINE_PATH, `${JSON.stringify({ ...baseline, files: current }, null, 2)}\n`)

      return
    }

    expect(
      shrank,
      `Counts dropped. Lower the baseline: UPDATE_RATCHET=1 npx vitest run css-important\n${shrank.join('\n')}`
    ).toEqual([])
  })
})
