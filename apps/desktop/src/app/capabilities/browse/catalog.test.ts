import { describe, expect, it } from 'vitest'

import type { SkillInfo } from '@/types/hermes'

import { buildCatalog, searchCatalog, startText } from './catalog'

const skill = (name: string, description: string, enabled = true) =>
  ({ category: 'misc', description, enabled, name }) as SkillInfo

const official = (name: string, description: string, installed = false) => ({
  category: 'misc',
  description,
  identifier: `official/misc/${name}`,
  installed,
  name,
  tags: []
})

const catalog = buildCatalog({
  cards: [],
  official: [
    official('slide-maker', 'Turn notes into a presentation'),
    official('mine', 'Offered under a name you already have'),
    official('there', 'Already installed', true)
  ],
  packages: [],
  skills: [skill('mine', 'Something of yours'), skill('chart-tool', 'Draw a chart from a spreadsheet')]
})

const names = (items: { name: string }[]) => items.map(item => item.name)

describe('plugin catalogue', () => {
  it('lists each skill once, and only offers what is not installed', () => {
    expect(names(catalog).sort()).toEqual(['chart-tool', 'mine', 'slide-maker'])
    expect(names(catalog.filter(item => !item.added))).toEqual(['slide-maker'])
  })

  it('finds an item from a plain request, whatever the word endings', () => {
    const { strong } = searchCatalog(catalog, 'make presentations from my notes')
    const { rest } = searchCatalog(catalog, 'presentation spreadsheet')

    expect(names(searchCatalog(catalog, 'presentations from my notes').strong)).toEqual(['slide-maker'])
    expect(names(strong)).toEqual(['slide-maker'])
    expect(names(rest).sort()).toEqual(['chart-tool', 'slide-maker'])
    expect(searchCatalog(catalog, '  ')).toEqual({ rest: [], strong: [] })
  })

  it('starts a skill by its own command', () => {
    const mine = catalog.find(item => item.name === 'mine')!

    expect(startText(mine, 'do it')).toBe('/mine do it')
  })
})
