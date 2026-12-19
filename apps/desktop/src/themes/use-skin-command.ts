import { useCallback } from 'react'

import { useTheme } from './context'
import { isAroTheme } from './presets'

// Old names land on a shipped theme so muscle memory works. `gold`/`hermes`
// only ever meant the classic gold look, so they reach Classic Hermes; `default`
// stays Nous because it is also the stock config value, which Desktop reads as
// "the Desktop default" everywhere else (boot, backend sync, setTheme).
const ALIASES: Record<string, string> = {
  ares: 'ember',
  default: 'nous',
  gold: 'classic',
  hermes: 'classic',
  'nous-light': 'nous'
}

export function useSkinCommand() {
  const { availableThemes, setTheme, themeName } = useTheme()

  return useCallback(
    (rawArg: string) => {
      const arg = rawArg.trim()

      if (!availableThemes.length) {
        return 'No desktop themes are available.'
      }

      // Cycling and listing lead with OLYQA's themes; community skins stay reachable by name.
      const featured = availableThemes.filter(t => isAroTheme(t.name))
      const cycle = featured.length ? featured : availableThemes
      const activeIndex = cycle.findIndex(t => t.name === themeName)

      if (!arg || arg === 'next') {
        const next = cycle[(activeIndex + 1) % cycle.length]!
        setTheme(next.name)

        return `Desktop theme switched to ${next.label}.`
      }

      if (arg === 'list' || arg === 'ls' || arg === 'status') {
        const row = (t: (typeof availableThemes)[number]) =>
          `${t.name === themeName ? '*' : ' '} ${t.name.padEnd(10)} ${t.label}`

        const community = availableThemes.filter(t => !isAroTheme(t.name))

        return [
          'Desktop themes:',
          ...featured.map(row),
          ...(community.length ? ['', 'Community themes:', ...community.map(row)] : []),
          '',
          'Use /skin <name>, or /skin to cycle OLYQA themes.'
        ].join('\n')
      }

      const normalized = arg.toLowerCase()
      const targetName = ALIASES[normalized] || normalized

      const target = availableThemes.find(
        t => t.name.toLowerCase() === targetName || t.label.toLowerCase() === normalized
      )

      if (!target) {
        return `Unknown desktop theme: ${arg}\nAvailable: ${availableThemes.map(t => t.name).join(', ')}`
      }

      setTheme(target.name)

      return `Desktop theme switched to ${target.label}.`
    },
    [availableThemes, setTheme, themeName]
  )
}
