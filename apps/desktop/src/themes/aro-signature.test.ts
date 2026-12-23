import { describe, expect, it } from 'vitest'

import { BUILTIN_THEMES } from './presets'

const luminance = (hex: string) => {
  const rgb = hex.match(/[\da-f]{2}/gi)?.map(part => parseInt(part, 16) / 255) ?? []
  const channels = rgb.map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))

  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}

const contrast = (a: string, b: string) => {
  const high = Math.max(luminance(a), luminance(b))
  const low = Math.min(luminance(a), luminance(b))

  return (high + 0.05) / (low + 0.05)
}

describe('OLYQA Signature palettes', () => {
  const palette = BUILTIN_THEMES.codex

  it('uses Charcoal and Electric Mint from the brand kit in dark mode', () => {
    expect(palette.darkColors?.background).toBe('#18181B')
    expect(palette.darkColors?.sidebarBackground).toBe('#121214')
    expect(palette.darkColors?.card).toBe('#27272A')
    expect(palette.darkColors?.primary).toBe('#4ADE80')
    expect(palette.darkColors?.ring).toBe('#4ADE80')
  })

  it('uses Crisp White, Deep Charcoal and Signal Green from the brand kit in light mode', () => {
    expect(palette.colors.background).toBe('#FFFFFF')
    expect(palette.colors.foreground).toBe('#121214')
    expect(palette.colors.primary).toBe('#16A34A')
    expect(palette.colors.ring).toBe('#16A34A')
  })

  it('provides WCAG AA contrast for primary action text in both modes', () => {
    expect(contrast(palette.colors.primary, palette.colors.primaryForeground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(palette.darkColors!.primary, palette.darkColors!.primaryForeground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(palette.colors.background, palette.colors.foreground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(palette.darkColors!.background, palette.darkColors!.foreground)).toBeGreaterThanOrEqual(4.5)
  })
})
