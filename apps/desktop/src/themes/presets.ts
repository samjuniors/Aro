/**
 * Built-in desktop themes. Names match the CLI skins / dashboard presets.
 * Add new themes here — no code changes needed elsewhere.
 *
 * The palette-bearing skins (nous, catppuccin, everforest, solarized) are forks
 * of their VS Code originals, converted by `buildThemeFromMarketplace` (see
 * ./install.ts) from the extensions below — the same path a Marketplace import
 * takes, so each is identical to installing the extension by hand and costs the
 * user neither the download nor the install step.
 *
 *   nous       ← github.github-vscode-theme   (Light Default / Dark Default)
 *   catppuccin ← Catppuccin.catppuccin-vsc    (Latte / Mocha)
 *   everforest ← sainnhe.everforest
 *   solarized  ← ryanolsonx.solarized
 *
 * Re-convert marketplace forks from the upstream extension rather than
 * hand-editing hexes; hand edits drift from upstream silently and can't be
 * re-derived. `nous-alt` is first-party — do not re-derive it from GitHub.
 */

import { THEME_PRESET_PALETTES } from '@hermes/shared'

import { skinToDesktopTheme } from './skin'
import type { DesktopTheme, DesktopThemeTypography } from './types'

// Color-emoji fonts to append to every stack as a last resort. None of the UI
// text/mono fonts carry emoji glyphs, so without this emoji render as tofu
// boxes on platforms whose default text font lacks them (e.g. Linux/#40364).
// Covers macOS, Windows, Linux, plus the `emoji` generic for anything else.
export const EMOJI_FALLBACK = '"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", emoji'

const SYSTEM_SANS =
  '"Geist Sans", "Geist", "Segoe WPC", "Segoe UI", -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, sans-serif, ' +
  EMOJI_FALLBACK

// Keep the bundled JetBrains Mono first in every mono fallback chain. Several
// theme display fonts (Courier Prime, IBM Plex Mono) do not cover Vietnamese /
// Latin Extended glyphs; falling directly to platform UI fonts makes code
// blocks visibly non-monospace. JetBrains Mono is bundled with the app and
// covers those glyphs, while the Linux fallbacks catch distros without it.
const SYSTEM_MONO =
  '"JetBrains Mono", "Cascadia Code", "Cascadia Mono", "DejaVu Sans Mono", "Liberation Mono", "Noto Sans Mono", ' +
  '"Noto Mono", "SF Mono", ui-monospace, Menlo, Monaco, Consolas, monospace, ' +
  EMOJI_FALLBACK

export const DEFAULT_TYPOGRAPHY: DesktopThemeTypography = { fontSans: SYSTEM_SANS, fontMono: SYSTEM_MONO }

/**
 * Nous — the canonical Hermes desktop identity, forked from the GitHub VS Code
 * theme (github.github-vscode-theme). Light is GitHub Light Default, dark is
 * GitHub Dark Default, both converted through the same path a Marketplace
 * install takes, so the palette here is byte-identical to importing the
 * extension yourself.
 *
 * Typography stays Hermes's own: a VS Code theme carries no font opinion, and
 * these are the stacks every skin has been rendering with.
 */
/**
 * GitHub — the upstream palette, unmodified.
 *
 * `nous` is a fork of this with its own accent, so shipping both keeps the
 * original available on its own terms instead of only existing as the thing
 * nous diverged from. Everything but the accent family is identical between
 * them; separate presets are what let nous's accent move without silently
 * redefining what "GitHub" means.
 */
export const githubTheme: DesktopTheme = {
  name: 'github',
  label: 'GitHub',
  description: 'GitHub Light Default and Dark Default',
  ...THEME_PRESET_PALETTES.github,
  typography: {
    fontSans: SYSTEM_SANS,
    fontMono: SYSTEM_MONO,
    fontUrl: 'https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&display=swap'
  },
  terminal: {
    foreground: '#1f2328',
    black: '#24292f',
    red: '#cf222e',
    green: '#116329',
    yellow: '#4d2d00',
    blue: '#0969da',
    magenta: '#8250df',
    cyan: '#1b7c83',
    white: '#6e7781',
    brightBlack: '#57606a',
    brightRed: '#a40e26',
    brightGreen: '#1a7f37',
    brightYellow: '#633c01',
    brightBlue: '#218bff',
    brightMagenta: '#a475f9',
    brightCyan: '#3192aa',
    brightWhite: '#8c959f'
  },
  darkTerminal: {
    foreground: '#e6edf3',
    black: '#484f58',
    red: '#ff7b72',
    green: '#3fb950',
    yellow: '#d29922',
    blue: '#58a6ff',
    magenta: '#bc8cff',
    cyan: '#39c5cf',
    white: '#b1bac4',
    brightBlack: '#6e7681',
    brightRed: '#ffa198',
    brightGreen: '#56d364',
    brightYellow: '#e3b341',
    brightBlue: '#79c0ff',
    brightMagenta: '#d2a8ff',
    brightCyan: '#56d4dd',
    brightWhite: '#ffffff'
  }
}

/** Catppuccin — Latte in light, Mocha in dark (Catppuccin.catppuccin-vsc). */

/**
 * Nous — the canonical Hermes desktop identity: GitHub's chrome carrying Nous
 * blue. Forked from github.github-vscode-theme (Light Default / Dark Default),
 * with only the accent family re-seeded; every neutral is upstream's.
 *
 * Two seeds, one blue. `#0053FD` is the brand color and reads at 5.4:1 on the
 * light sidebar, but only 3.6:1 on the near-black dark one — so dark carries
 * `#4a84fe`, the same hue (263°) lifted to clear AA at 5.9:1. The soft
 * surfaces below are mixed from those seeds in OKLab, which is what keeps a
 * saturated blue from drifting violet on its way to white.
 */
export const nousTheme: DesktopTheme = {
  name: 'nous',
  label: 'Nous',
  description: 'GitHub chrome, Nous blue accent',
  ...THEME_PRESET_PALETTES.nous,
  typography: {
    fontSans: SYSTEM_SANS,
    fontMono: SYSTEM_MONO,
    fontUrl: 'https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&display=swap'
  },
  terminal: {
    foreground: '#1f2328',
    black: '#24292f',
    red: '#cf222e',
    green: '#116329',
    yellow: '#4d2d00',
    blue: '#0969da',
    magenta: '#8250df',
    cyan: '#1b7c83',
    white: '#6e7781',
    brightBlack: '#57606a',
    brightRed: '#a40e26',
    brightGreen: '#1a7f37',
    brightYellow: '#633c01',
    brightBlue: '#218bff',
    brightMagenta: '#a475f9',
    brightCyan: '#3192aa',
    brightWhite: '#8c959f'
  },
  darkTerminal: {
    foreground: '#e6edf3',
    black: '#484f58',
    red: '#ff7b72',
    green: '#3fb950',
    yellow: '#d29922',
    blue: '#58a6ff',
    magenta: '#bc8cff',
    cyan: '#39c5cf',
    white: '#b1bac4',
    brightBlack: '#6e7681',
    brightRed: '#ffa198',
    brightGreen: '#56d364',
    brightYellow: '#e3b341',
    brightBlue: '#79c0ff',
    brightMagenta: '#d2a8ff',
    brightCyan: '#56d4dd',
    brightWhite: '#ffffff'
  }
}

/** Catppuccin — Latte in light, Mocha in dark (Catppuccin.catppuccin-vsc). */
export const catppuccinTheme: DesktopTheme = {
  name: 'catppuccin',
  label: 'Catppuccin',
  description: 'Soothing pastels — Latte and Mocha',
  ...THEME_PRESET_PALETTES.catppuccin,
  terminal: {
    foreground: '#4c4f69',
    cursor: '#dc8a78',
    selectionBackground: '#acb0be',
    black: '#5c5f77',
    red: '#d20f39',
    green: '#40a02b',
    yellow: '#df8e1d',
    blue: '#1e66f5',
    magenta: '#ea76cb',
    cyan: '#179299',
    white: '#acb0be',
    brightBlack: '#6c6f85',
    brightRed: '#de293e',
    brightGreen: '#49af3d',
    brightYellow: '#eea02d',
    brightBlue: '#456eff',
    brightMagenta: '#fe85d8',
    brightCyan: '#2d9fa8',
    brightWhite: '#bcc0cc'
  },
  darkTerminal: {
    foreground: '#cdd6f4',
    cursor: '#f5e0dc',
    selectionBackground: '#585b70',
    black: '#45475a',
    red: '#f38ba8',
    green: '#a6e3a1',
    yellow: '#f9e2af',
    blue: '#89b4fa',
    magenta: '#f5c2e7',
    cyan: '#94e2d5',
    white: '#a6adc8',
    brightBlack: '#585b70',
    brightRed: '#f37799',
    brightGreen: '#89d88b',
    brightYellow: '#ebd391',
    brightBlue: '#74a8fc',
    brightMagenta: '#f2aede',
    brightCyan: '#6bd7ca',
    brightWhite: '#bac2de'
  }
}

/** Everforest — warm, low-contrast forest greens (sainnhe.everforest). */
export const everforestTheme: DesktopTheme = {
  name: 'everforest',
  label: 'Everforest',
  description: 'Warm, low-contrast forest greens',
  ...THEME_PRESET_PALETTES.everforest,
  terminal: {
    foreground: '#5c6a72',
    cursor: '#5c6a72',
    black: '#5c6a72',
    red: '#f85552',
    green: '#8da101',
    yellow: '#dfa000',
    blue: '#3a94c5',
    magenta: '#df69ba',
    cyan: '#35a77c',
    white: '#939f91',
    brightBlack: '#5c6a72',
    brightRed: '#f85552',
    brightGreen: '#8da101',
    brightYellow: '#dfa000',
    brightBlue: '#3a94c5',
    brightMagenta: '#df69ba',
    brightCyan: '#35a77c',
    brightWhite: '#f4f0d9'
  },
  darkTerminal: {
    foreground: '#d3c6aa',
    cursor: '#d3c6aa',
    black: '#343f44',
    red: '#e67e80',
    green: '#a7c080',
    yellow: '#dbbc7f',
    blue: '#7fbbb3',
    magenta: '#d699b6',
    cyan: '#83c092',
    white: '#d3c6aa',
    brightBlack: '#859289',
    brightRed: '#e67e80',
    brightGreen: '#a7c080',
    brightYellow: '#dbbc7f',
    brightBlue: '#7fbbb3',
    brightMagenta: '#d699b6',
    brightCyan: '#83c092',
    brightWhite: '#d3c6aa'
  }
}

/** Solarized — Ethan Schoonover's fixed-contrast pair (ryanolsonx.solarized). */
export const solarizedTheme: DesktopTheme = {
  name: 'solarized',
  label: 'Solarized',
  description: 'Fixed-contrast light and dark',
  ...THEME_PRESET_PALETTES.solarized,
  terminal: {
    foreground: '#657b83',
    black: '#657b83',
    red: '#dc322f',
    green: '#859900',
    yellow: '#b58900',
    blue: '#268bd2',
    magenta: '#d33682',
    cyan: '#2aa198',
    white: '#eee8d5',
    brightBlack: '#657b83',
    brightRed: '#cb4b16',
    brightGreen: '#859900',
    brightYellow: '#657b83',
    brightBlue: '#839496',
    brightMagenta: '#6c71c4',
    brightCyan: '#93a1a1',
    brightWhite: '#eee8d5'
  },
  darkTerminal: {
    foreground: '#839496',
    cursor: '#ffffff',
    selectionBackground: '#ffffff40',
    black: '#14181d',
    red: '#dc322f',
    green: '#859900',
    yellow: '#b58900',
    blue: '#268bd2',
    magenta: '#d33682',
    cyan: '#2aa198',
    white: '#e5e5e5',
    brightBlack: '#676767',
    brightRed: '#dc322f',
    brightGreen: '#859900',
    brightYellow: '#b58900',
    brightBlue: '#268bd2',
    brightMagenta: '#d33682',
    brightCyan: '#2aa198',
    brightWhite: '#e5e5e5'
  }
}

/**
 * Nous Alt — the hand-authored Nous from before the GitHub fork. Light is
 * glass neutrals with brand blue; dark is cream on mission-blue.
 */
export const nousAltTheme: DesktopTheme = {
  name: 'nous-alt',
  label: 'Nous Alt',
  description: 'Glass neutrals, cream on mission-blue',
  ...THEME_PRESET_PALETTES['nous-alt'],
  typography: {
    fontSans: SYSTEM_SANS,
    fontMono: SYSTEM_MONO,
    fontUrl: 'https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&display=swap'
  }
}

// The converter's input: the keys it reads from `hermes_cli/skin_engine.py`'s
// `default` skin. Light is that skin's `light_colors` overlay (its goldenrod
// ladder for white backgrounds; `banner_border` is not overridden there) with
// one change: the ink. The CLI's `#5C4718` is a single-weight terminal color,
// but Desktop sets secondary and tertiary text at 74% / 54% of it, which left
// them at 4.2:1 / 2.7:1. A deeper ink of the same brown gives 6.5:1 / 3.5:1,
// the levels Nous Light has.
const CLASSIC_DARK_SKIN_COLORS = {
  status_bar_bg: '#1a1a2e',
  banner_text: '#FFF8DC',
  ui_accent: '#FFBF00',
  banner_border: '#CD7F32',
  banner_dim: '#B8860B',
  ui_error: '#ef5350',
  completion_menu_bg: '#1a1a2e'
}

const CLASSIC_LIGHT_SKIN_COLORS = {
  status_bar_bg: '#F5F5F5',
  banner_text: '#2B2109',
  ui_accent: '#D89B04',
  banner_border: '#CD7F32',
  banner_dim: '#B8860B',
  ui_error: '#C62828',
  completion_menu_bg: '#F5F5F5'
}

const classicPalette = (colors: Record<string, string>) => skinToDesktopTheme({ name: 'classic', colors })!.colors

/**
 * Classic Hermes — the CLI's stock `default` skin (gold on navy), offered as a
 * Desktop pick under its OWN id. Never `default`: stock config ships
 * `display.skin: default`, and Desktop reads that as "no pick" (→ nous), so a
 * user only ever gets Classic by choosing it (#76579). Both palettes go through
 * the converter a backend skin takes, so each mode paints what the CLI paints
 * in a dark or light terminal.
 */
export const classicTheme: DesktopTheme = {
  name: 'classic',
  label: 'Classic Hermes',
  description: "Gold on navy, the CLI's original look",
  colors: classicPalette(CLASSIC_LIGHT_SKIN_COLORS),
  darkColors: classicPalette(CLASSIC_DARK_SKIN_COLORS)
}

/**
 * Midnight — deep blue-violet, near-monotone. Dark only: it has no light
 * palette because the whole idea is the dark end of the spectrum.
 */
export const midnightTheme: DesktopTheme = {
  name: 'midnight',
  label: 'Midnight',
  description: 'Deep blue-violet with cool accents',
  ...THEME_PRESET_PALETTES.midnight,
  typography: {
    fontMono: `"JetBrains Mono", ${SYSTEM_MONO}`,
    fontUrl: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap'
  }
}

export const emberTheme: DesktopTheme = {
  name: 'ember',
  label: 'Ember',
  description: 'Warm crimson and bronze — forge vibes',
  ...THEME_PRESET_PALETTES.ember,
  typography: {
    fontMono: `"IBM Plex Mono", ${SYSTEM_MONO}`,
    fontUrl: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;700&display=swap'
  }
}

/** Clean grayscale. Matches the CLI mono skin and dashboard mono theme. */
export const monoTheme: DesktopTheme = {
  name: 'mono',
  label: 'Mono',
  description: 'Clean grayscale — minimal and focused',
  ...THEME_PRESET_PALETTES.mono
}

/** Neon green on black. Matches the CLI cyberpunk skin and dashboard theme. */
export const cyberpunkTheme: DesktopTheme = {
  name: 'cyberpunk',
  label: 'Cyberpunk',
  description: 'Neon green on black — matrix terminal',
  ...THEME_PRESET_PALETTES.cyberpunk,
  typography: {
    fontMono: `"Courier New", Courier, ${SYSTEM_MONO}`,
    fontSans: `"Courier New", Courier, ${SYSTEM_MONO}`
  }
}

/** Cool slate blue for developers. Matches the CLI slate skin. */
export const slateTheme: DesktopTheme = {
  name: 'slate',
  label: 'Slate',
  description: 'Cool slate blue — focused developer theme',
  ...THEME_PRESET_PALETTES.slate,
  typography: {
    fontMono: `"JetBrains Mono", ${SYSTEM_MONO}`
  }
}

/** Aro Obsidian — the canonical Aro desktop identity. Deep neutral dark, violet iris accent. */
export const obsidianTheme: DesktopTheme = {
  name: 'obsidian',
  label: 'Obsidian',
  description: 'Deep neutral dark, violet iris accent — Aro canonical',
  colors: {
    background: '#0c0e14',
    foreground: '#eaecf3',
    card: '#12151d',
    cardForeground: '#eaecf3',
    popover: '#1b202b',
    popoverForeground: '#eaecf3',
    primary: '#7c6bff',
    primaryForeground: '#ffffff',
    secondary: '#12151d',
    secondaryForeground: '#a3acbe',
    muted: '#0f1218',
    mutedForeground: '#727c94',
    accent: '#1a1e29',
    accentForeground: '#eaecf3',
    destructive: '#ff6b7a',
    destructiveForeground: '#ffffff',
    border: '#1f232f',
    input: '#1f232f',
    ring: '#7c6bff',
    sidebarBackground: '#090b10'
  },
  darkColors: {
    background: '#0c0e14',
    foreground: '#eaecf3',
    card: '#12151d',
    cardForeground: '#eaecf3',
    popover: '#1b202b',
    popoverForeground: '#eaecf3',
    primary: '#7c6bff',
    primaryForeground: '#ffffff',
    secondary: '#12151d',
    secondaryForeground: '#a3acbe',
    muted: '#0f1218',
    mutedForeground: '#727c94',
    accent: '#1a1e29',
    accentForeground: '#eaecf3',
    destructive: '#ff6b7a',
    destructiveForeground: '#ffffff',
    border: '#1f232f',
    input: '#1f232f',
    ring: '#7c6bff',
    sidebarBackground: '#090b10'
  },
  typography: {
    fontSans: '"Geist Sans", "Geist", ' + SYSTEM_SANS,
    fontMono: SYSTEM_MONO
  }
}

/** Daylight — clean light, high legibility. Violet iris accent, mint state. */
export const daylightTheme: DesktopTheme = {
  name: 'daylight',
  label: 'Daylight',
  description: 'Clean light · high legibility — Aro canonical light',
  colors: {
    background: '#ffffff',
    foreground: '#15181f',
    card: '#f7f8fb',
    cardForeground: '#15181f',
    popover: '#ffffff',
    popoverForeground: '#15181f',
    primary: '#5b4ce6',
    primaryForeground: '#ffffff',
    secondary: '#f4f5f8',
    secondaryForeground: '#3f4655',
    muted: '#f3f4f8',
    mutedForeground: '#6b7383',
    accent: '#eceef3',
    accentForeground: '#15181f',
    destructive: '#d8404f',
    destructiveForeground: '#ffffff',
    border: '#dfe3ea',
    input: '#dfe3ea',
    ring: '#5b4ce6',
    sidebarBackground: '#f4f5f8'
  },
  darkColors: {
    background: '#ffffff',
    foreground: '#15181f',
    card: '#f7f8fb',
    cardForeground: '#15181f',
    popover: '#ffffff',
    popoverForeground: '#15181f',
    primary: '#5b4ce6',
    primaryForeground: '#ffffff',
    secondary: '#f4f5f8',
    secondaryForeground: '#3f4655',
    muted: '#f3f4f8',
    mutedForeground: '#6b7383',
    accent: '#eceef3',
    accentForeground: '#15181f',
    destructive: '#d8404f',
    destructiveForeground: '#ffffff',
    border: '#dfe3ea',
    input: '#dfe3ea',
    ring: '#5b4ce6',
    sidebarBackground: '#f4f5f8'
  },
  typography: {
    fontSans: '"Geist Sans", "Geist", ' + SYSTEM_SANS,
    fontMono: SYSTEM_MONO
  }
}

/** Nord — arctic blue-grey, frost accent. */
export const nordTheme: DesktopTheme = {
  name: 'nord',
  label: 'Nord',
  description: 'Arctic blue-grey · frost accent',
  colors: {
    background: '#2a303b',
    foreground: '#eceff4',
    card: '#313845',
    cardForeground: '#eceff4',
    popover: '#333b49',
    popoverForeground: '#eceff4',
    primary: '#88c0d0',
    primaryForeground: '#1f232c',
    secondary: '#313845',
    secondaryForeground: '#c8cfdb',
    muted: '#2d3440',
    mutedForeground: '#8d97a8',
    accent: '#3a4252',
    accentForeground: '#eceff4',
    destructive: '#bf616a',
    destructiveForeground: '#ffffff',
    border: '#3b4354',
    input: '#3b4354',
    ring: '#88c0d0',
    sidebarBackground: '#242933'
  },
  darkColors: {
    background: '#2a303b',
    foreground: '#eceff4',
    card: '#313845',
    cardForeground: '#eceff4',
    popover: '#333b49',
    popoverForeground: '#eceff4',
    primary: '#88c0d0',
    primaryForeground: '#1f232c',
    secondary: '#313845',
    secondaryForeground: '#c8cfdb',
    muted: '#2d3440',
    mutedForeground: '#8d97a8',
    accent: '#3a4252',
    accentForeground: '#eceff4',
    destructive: '#bf616a',
    destructiveForeground: '#ffffff',
    border: '#3b4354',
    input: '#3b4354',
    ring: '#88c0d0',
    sidebarBackground: '#242933'
  },
  typography: {
    fontSans: '"Geist Sans", "Geist", ' + SYSTEM_SANS,
    fontMono: SYSTEM_MONO
  }
}

/** Paper — warm light editorial, ink on paper. */
export const paperTheme: DesktopTheme = {
  name: 'paper',
  label: 'Paper',
  description: 'Warm light · ink on paper — editorial light',
  colors: {
    background: '#faf7f0',
    foreground: '#23201a',
    card: '#f4f0e6',
    cardForeground: '#23201a',
    popover: '#fbf9f3',
    popoverForeground: '#23201a',
    primary: '#8a5cf6',
    primaryForeground: '#ffffff',
    secondary: '#f4f0e6',
    secondaryForeground: '#4b463c',
    muted: '#f0ebe0',
    mutedForeground: '#7a7262',
    accent: '#e9e3d5',
    accentForeground: '#23201a',
    destructive: '#c7453f',
    destructiveForeground: '#ffffff',
    border: '#dcd4c3',
    input: '#dcd4c3',
    ring: '#8a5cf6',
    sidebarBackground: '#f1ede3'
  },
  darkColors: {
    background: '#faf7f0',
    foreground: '#23201a',
    card: '#f4f0e6',
    cardForeground: '#23201a',
    popover: '#fbf9f3',
    popoverForeground: '#23201a',
    primary: '#8a5cf6',
    primaryForeground: '#ffffff',
    secondary: '#f4f0e6',
    secondaryForeground: '#4b463c',
    muted: '#f0ebe0',
    mutedForeground: '#7a7262',
    accent: '#e9e3d5',
    accentForeground: '#23201a',
    destructive: '#c7453f',
    destructiveForeground: '#ffffff',
    border: '#dcd4c3',
    input: '#dcd4c3',
    ring: '#8a5cf6',
    sidebarBackground: '#f1ede3'
  },
  typography: {
    fontSans: '"Geist Sans", "Geist", ' + SYSTEM_SANS,
    fontMono: SYSTEM_MONO
  }
}

/** Ink — editorial dark, terracotta on near-black paper. */
export const inkTheme: DesktopTheme = {
  name: 'ink',
  label: 'Ink',
  description: 'Editorial dark · serif on near-black paper',
  colors: {
    background: '#1a1611',
    foreground: '#f0ead9',
    card: '#221d17',
    cardForeground: '#f0ead9',
    popover: '#241e18',
    popoverForeground: '#f0ead9',
    primary: '#e8663a',
    primaryForeground: '#100d0a',
    secondary: '#221d17',
    secondaryForeground: '#c3b8a3',
    muted: '#1e1913',
    mutedForeground: '#8d8271',
    accent: '#2b241c',
    accentForeground: '#f0ead9',
    destructive: '#dd6a5c',
    destructiveForeground: '#ffffff',
    border: '#3a3128',
    input: '#3a3128',
    ring: '#e8663a',
    sidebarBackground: '#16120e'
  },
  darkColors: {
    background: '#1a1611',
    foreground: '#f0ead9',
    card: '#221d17',
    cardForeground: '#f0ead9',
    popover: '#241e18',
    popoverForeground: '#f0ead9',
    primary: '#e8663a',
    primaryForeground: '#100d0a',
    secondary: '#221d17',
    secondaryForeground: '#c3b8a3',
    muted: '#1e1913',
    mutedForeground: '#8d8271',
    accent: '#2b241c',
    accentForeground: '#f0ead9',
    destructive: '#dd6a5c',
    destructiveForeground: '#ffffff',
    border: '#3a3128',
    input: '#3a3128',
    ring: '#e8663a',
    sidebarBackground: '#16120e'
  },
  typography: {
    fontSans: '"Geist Sans", "Geist", ' + SYSTEM_SANS,
    fontMono: SYSTEM_MONO
  }
}

const charcoalColors: DesktopTheme['colors'] = {
  background: '#181818',
  foreground: '#f5f5f5',
  card: '#282828',
  cardForeground: '#f5f5f5',
  popover: '#282828',
  popoverForeground: '#f5f5f5',
  primary: '#2c67c5',
  primaryForeground: '#ffffff',
  secondary: '#363636',
  secondaryForeground: '#dedede',
  muted: '#282828',
  mutedForeground: '#a6a6a6',
  accent: '#2c3336',
  accentForeground: '#f5f5f5',
  destructive: '#eb7570',
  destructiveForeground: '#181818',
  border: '#2e3436',
  input: '#414141',
  ring: '#6698e8',
  sidebarBackground: '#191c1d'
}

export const BUILTIN_THEMES: Record<string, DesktopTheme> = {
  charcoal: {
    ...obsidianTheme,
    name: 'charcoal',
    label: 'Charcoal',
    description: 'Neutral charcoal surfaces, pale text and blue actions',
    colors: charcoalColors,
    darkColors: charcoalColors
  },
  codex: {
    ...obsidianTheme,
    name: 'codex',
    label: 'Aro Signature',
    description: 'Graphite, satin silver and restrained lime — three colours in both modes',
    // Aro keeps the Codex layout but owns a distinct, accessible palette.
    // Light: porcelain + graphite + olive lime. Dark: ink + silver + soft lime.
    colors: {
      background: '#F7F7F3',
      foreground: '#25272B',
      card: '#FFFFFF',
      cardForeground: '#25272B',
      popover: '#FFFFFF',
      popoverForeground: '#25272B',
      primary: '#57751D',
      primaryForeground: '#FFFFFF',
      secondary: '#ECEEE9',
      secondaryForeground: '#34383B',
      muted: '#EFF0EC',
      mutedForeground: '#565C58',
      accent: '#E8EDD9',
      accentForeground: '#25272B',
      destructive: '#B42318',
      destructiveForeground: '#FFFFFF',
      border: '#D8DDD3',
      input: '#C5CCBF',
      ring: '#57751D',
      sidebarBackground: '#F0F2EC',
      midground: '#57751D',
      midgroundForeground: '#FFFFFF'
    },
    darkColors: {
      background: '#0D0E10',
      foreground: '#E9ECEF',
      card: '#1A1D20',
      cardForeground: '#E9ECEF',
      popover: '#1A1D20',
      popoverForeground: '#E9ECEF',
      primary: '#B8E35B',
      primaryForeground: '#14180E',
      secondary: '#292C31',
      secondaryForeground: '#C4CAD0',
      muted: '#24272B',
      mutedForeground: '#A5ADB5',
      accent: '#30392B',
      accentForeground: '#E2EFCC',
      destructive: '#E46464',
      destructiveForeground: '#14180E',
      border: '#343940',
      input: '#454B51',
      ring: '#B8E35B',
      sidebarBackground: '#121417',
      midground: '#B8E35B',
      midgroundForeground: '#14180E'
    }
  },
  obsidian: obsidianTheme,
  daylight: daylightTheme,
  nord: nordTheme,
  ember: emberTheme,
  paper: paperTheme,
  ink: inkTheme,
  nous: nousTheme,
  github: githubTheme,
  catppuccin: catppuccinTheme,
  everforest: everforestTheme,
  solarized: solarizedTheme,
  'nous-alt': nousAltTheme,
  classic: classicTheme,
  midnight: midnightTheme,
  mono: monoTheme,
  slate: slateTheme,
  cyberpunk: cyberpunkTheme
}

export const BUILTIN_THEME_LIST = Object.values(BUILTIN_THEMES)

/**
 * The themes Aro ships and tests (palette contrast, gallery). Every other built-in
 * skin is a community theme: still installed, still resolvable by name (a saved
 * choice or `/skin <name>` keeps working), but not offered in the Appearance
 * picker and not part of `/skin` cycling.
 */
export const ARO_THEME_NAMES = ['codex', 'charcoal', 'obsidian', 'daylight', 'nord', 'ember', 'paper', 'ink'] as const

export const isAroTheme = (name: string): boolean => (ARO_THEME_NAMES as readonly string[]).includes(name)

/** Skin used when nothing is persisted or the persisted name is retired. */
export const DEFAULT_SKIN_NAME = 'nous'

/** Names that no longer resolve to a skin of their own. A stored pick of one
 *  falls back to DEFAULT_SKIN_NAME, and a cached backend theme under one is
 *  dropped (the reverted #130015 build cached the CLI `default` skin as a
 *  second "Classic Hermes"). */
export const RETIRED_SKINS = new Set(['nous-light', 'default', 'gold'])
