import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

// Per-file ratchet for hardcoded English UI strings in `.tsx` (DESIGN.md 11).
//
//  - A file may never gain a hit.
//  - A count that drops MUST be lowered in no-literal-ui-strings.baseline.json in
//    the same change, so the baseline only shrinks:
//    `UPDATE_RATCHET=1 npx vitest run no-literal-ui-strings`.
//  - A line carrying `i18n-allow: <reason>` is not counted (brand names, demo
//    fixtures, developer-only surfaces).
//
// Two metrics, both heuristic on purpose (a real parser would be stricter but
// the ratchet only needs to catch growth):
//   attrs: static capitalised JSX attribute text for aria-label, placeholder,
//          title, alt and label.
//   text:  capitalised static text between a tag's `>` and the next `<`.

const SRC_ROOT = resolve(__dirname, '../..')
const BASELINE_PATH = resolve(__dirname, 'no-literal-ui-strings.baseline.json')

const SKIP_DIRS = new Set(['node_modules', 'dist', '__tests__', 'build', 'fonts', 'i18n', 'test', 'debug'])
const SKIP_FILES = new Set<string>()

type Metric = 'attrs' | 'text'

const COUNTERS: Record<Metric, { hint: string; re: RegExp }> = {
  attrs: {
    re: /(?:aria-label|placeholder|title|alt|label)="[A-Z][^"{}]*"/g,
    hint: 'read it from useI18n() (t.<namespace>.<key>) and add it to every locale'
  },
  text: {
    re: /(?<![=-])>[ \t]*[A-Z][A-Za-z]*(?:[ ][A-Za-z&',.…?!-]+)*[ \t]*</g,
    hint: 'read it from useI18n() (t.<namespace>.<key>) and add it to every locale'
  }
}

const METRICS = Object.keys(COUNTERS) as Metric[]

type FileCounts = Partial<Record<Metric, number>>

function collect(dir: string): string[] {
  const results: string[] = []

  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) {
      continue
    }

    const full = join(dir, entry)

    if (statSync(full).isDirectory()) {
      results.push(...collect(full))
    } else if (entry.endsWith('.tsx') && !/\.(test|manual\.test)\.tsx$/.test(entry)) {
      const rel = full.slice(SRC_ROOT.length + 1).replace(/\\/g, '/')

      if (!SKIP_FILES.has(rel)) {
        results.push(full)
      }
    }
  }

  return results
}

function scan(): Record<string, FileCounts> {
  const out: Record<string, FileCounts> = {}

  for (const file of collect(SRC_ROOT)) {
    const rel = file.slice(SRC_ROOT.length + 1).replace(/\\/g, '/')
    const counts: FileCounts = {}

    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (line.includes('i18n-allow:') || /^\s*(\/\/|\*|\/\*)/.test(line)) {
        continue
      }

      for (const metric of METRICS) {
        const hits = line.match(COUNTERS[metric].re)

        if (hits) {
          counts[metric] = (counts[metric] ?? 0) + hits.length
        }
      }
    }

    if (Object.keys(counts).length > 0) {
      out[rel] = counts
    }
  }

  return out
}

interface Baseline {
  description: string
  files: Record<string, FileCounts>
  generated: boolean
  version: number
}

const readBaseline = (): Baseline => JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline

function sortedFiles(files: Record<string, FileCounts>): Record<string, FileCounts> {
  return Object.fromEntries(
    Object.keys(files)
      .sort()
      .map(path => [
        path,
        Object.fromEntries(
          Object.keys(files[path]!)
            .sort()
            .map(m => [m, files[path]![m as Metric]])
        )
      ])
  )
}

describe('no-literal-ui-strings ratchet', () => {
  it('never grows, and the baseline never hides shrinkage', () => {
    const current = scan()
    const baseline = readBaseline()
    const grew: string[] = []
    const shrank: string[] = []

    for (const path of new Set([...Object.keys(current), ...Object.keys(baseline.files)])) {
      for (const metric of METRICS) {
        const now = current[path]?.[metric] ?? 0
        const before = baseline.files[path]?.[metric] ?? 0

        if (now > before) {
          grew.push(`${path}: ${metric} ${before} -> ${now} (${COUNTERS[metric].hint})`)
        } else if (now < before) {
          shrank.push(`${path}: ${metric} ${before} -> ${now}`)
        }
      }
    }

    expect(grew, `Hardcoded UI strings grew:\n${grew.join('\n')}`).toEqual([])

    if (shrank.length > 0 && process.env.UPDATE_RATCHET === '1') {
      writeFileSync(BASELINE_PATH, `${JSON.stringify({ ...baseline, files: sortedFiles(current) }, null, 2)}\n`)

      return
    }

    expect(
      shrank,
      `Counts dropped. Lower the baseline in this change: UPDATE_RATCHET=1 npx vitest run no-literal-ui-strings\n${shrank.join('\n')}`
    ).toEqual([])
  }, 30_000)
})
