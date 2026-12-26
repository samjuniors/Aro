import { expect, it } from 'vitest'

import type { HermesPlugin } from './plugin'

const bundled = import.meta.glob<{ default: HermesPlugin }>('../plugins/*/plugin.{js,ts,tsx}', { eager: true })

it('discovers each bundled plugin identity exactly once, including canonical Bot Mode', () => {
  const plugins = Object.values(bundled)
    .map(module => module.default)
    .filter(plugin => Boolean(plugin?.id))
  const identities = plugins.map(plugin => plugin.id)

  expect(new Set(identities).size).toBe(identities.length)
  expect(plugins.find(plugin => plugin.id === 'hermes-bots')?.register).toBeTypeOf('function')
})
