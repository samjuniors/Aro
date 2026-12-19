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

describe('Aro Signature palettes', () => {
  const palette = BUILTIN_THEMES.codex

  it('uses neutral greys and lime for dark-mode identity', () => {
    expect(palette.darkColors?.background).toBe('#191919')
    expect(palette.darkColors?.secondaryForeground).toBe('#C8C8C8')
    expect(palette.darkColors?.primary).toBe('#B8E35B')
    expect(palette.darkColors?.ring).toBe('#B8E35B')
  })

  it('uses porcelain, graphite and olive lime for light-mode identity', () => {
    expect(palette.colors.background).toBe('#F7F7F3')
    expect(palette.colors.foreground).toBe('#25272B')
    expect(palette.colors.primary).toBe('#57751D')
    expect(palette.colors.ring).toBe('#57751D')
  })

  it('provides WCAG AA contrast for primary action text in both modes', () => {
    expect(contrast(palette.colors.primary, palette.colors.primaryForeground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(palette.darkColors!.primary, palette.darkColors!.primaryForeground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(palette.colors.background, palette.colors.foreground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(palette.darkColors!.background, palette.darkColors!.foreground)).toBeGreaterThanOrEqual(4.5)
  })
})
