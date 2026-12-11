import { atom } from 'nanostores'

export const DEFAULT_CODE_FONT_FAMILY = "'JetBrains Mono', 'Cascadia Code', 'SF Mono', Menlo, Monaco, Consolas, monospace"
export const DEFAULT_CODE_FONT_SIZE = 13

export const CODE_FONT_SUGGESTIONS = [
  'JetBrains Mono',
  'Cascadia Code',
  'Fira Code',
  'Monaspace Neon',
  'SF Mono',
  'Menlo',
  'Source Code Pro'
] as const

export const CODE_FONT_SIZE_PRESETS = [11, 12, 13, 14, 15, 16] as const
export type CodeFontSize = (typeof CODE_FONT_SIZE_PRESETS)[number]

const CODE_FONT_SIZE_KEY = 'hermes.desktop.code-font-size.v1'
const CODE_FONT_FAMILY_KEY = 'hermes.desktop.code-font-family.v1'

function normalizeCodeFontSize(value: unknown): number {
  const num = Number(value)

  return Number.isFinite(num) && num >= 9 && num <= 24 ? Math.round(num) : DEFAULT_CODE_FONT_SIZE
}

export function normalizeCodeFontFamily(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function quoteSingleFamily(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

export function resolveCodeFontFamily(value: unknown): string {
  const configured = normalizeCodeFontFamily(value)

  if (!configured) {
    return DEFAULT_CODE_FONT_FAMILY
  }

  const preferred = configured.includes(',') || /['"]/.test(configured) ? configured : quoteSingleFamily(configured)

  return `${preferred}, ${DEFAULT_CODE_FONT_FAMILY}`
}

export const $codeFontFamily = atom<string>(
  typeof window !== 'undefined'
    ? normalizeCodeFontFamily(localStorage.getItem(CODE_FONT_FAMILY_KEY))
    : ''
)

export const $codeFontSize = atom<number>(
  typeof window !== 'undefined'
    ? normalizeCodeFontSize(localStorage.getItem(CODE_FONT_SIZE_KEY))
    : DEFAULT_CODE_FONT_SIZE
)

export function setCodeFontFamily(value: string): void {
  const normalized = normalizeCodeFontFamily(value)
  $codeFontFamily.set(normalized)

  if (typeof window !== 'undefined') {
    if (!normalized) {
      localStorage.removeItem(CODE_FONT_FAMILY_KEY)
      document.documentElement.style.removeProperty('--code-font-family')
    } else {
      localStorage.setItem(CODE_FONT_FAMILY_KEY, normalized)
      document.documentElement.style.setProperty('--code-font-family', resolveCodeFontFamily(normalized))
    }
  }
}

export function setCodeFontSize(value: number): void {
  const normalized = normalizeCodeFontSize(value)
  $codeFontSize.set(normalized)

  if (typeof window !== 'undefined') {
    if (normalized === DEFAULT_CODE_FONT_SIZE) {
      localStorage.removeItem(CODE_FONT_SIZE_KEY)
      document.documentElement.style.removeProperty('--code-font-size')
    } else {
      localStorage.setItem(CODE_FONT_SIZE_KEY, String(normalized))
      document.documentElement.style.setProperty('--code-font-size', `${normalized}px`)
    }
  }
}

if (typeof window !== 'undefined') {
  $codeFontFamily.subscribe(value => {
    if (value) {
      document.documentElement.style.setProperty('--code-font-family', resolveCodeFontFamily(value))
    } else {
      document.documentElement.style.removeProperty('--code-font-family')
    }
  })
  $codeFontSize.subscribe(value => {
    if (value === DEFAULT_CODE_FONT_SIZE) {
      document.documentElement.style.removeProperty('--code-font-size')
    } else {
      document.documentElement.style.setProperty('--code-font-size', `${value}px`)
    }
  })
}
