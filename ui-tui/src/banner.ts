const RICH_RE = /\[(?:bold\s+)?(?:dim\s+)?(#(?:[0-9a-fA-F]{3,8}))\]([\s\S]*?)(\[\/\])/g

export function parseRichMarkup(markup: string): Line[] {
  const lines: Line[] = []

  for (const raw of markup.split('\n')) {
    const trimmed = raw.trimEnd()

    if (!trimmed) {
      lines.push(['', ' '])

      continue
    }

    const matches = [...trimmed.matchAll(RICH_RE)]

    if (!matches.length) {
      lines.push(['', trimmed])

      continue
    }

    let cursor = 0

    for (const m of matches) {
      const before = trimmed.slice(cursor, m.index)

      if (before) {
        lines.push(['', before])
      }

      lines.push([m[1]!, m[2]!])
      cursor = m.index! + m[0].length
    }

    if (cursor < trimmed.length) {
      lines.push(['', trimmed.slice(cursor)])
    }
  }

  return lines
}

/** [play triangle, letters] per row; same wordmark as `_WORDMARK` in aro_cli/banner.py. */
export const WORDMARK: readonly (readonly [string, string])[] = [
  ['█▄  ', '█▀▀█ █    ▀▄ ▄▀ █▀▀█  █▀▀█'],
  ['███▄', '█  █ █      █   █ ▄█  █▄▄█'],
  ['█▀  ', '▀▀▀▀ ▀▀▀▀   ▀   ▀▀▀▀▀ ▀  ▀']
]

export const WORDMARK_WIDTH = Math.max(...WORDMARK.map(([mark, letters]) => mark.length + 2 + letters.length))

export const artWidth = (lines: Line[]) => lines.reduce((m, [, t]) => Math.max(m, t.length), 0)

type Line = [string, string]
