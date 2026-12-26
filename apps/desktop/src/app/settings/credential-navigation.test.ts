import { describe, expect, it, vi } from 'vitest'

import { TRANSLATIONS } from '@/i18n'
import { KeyRound } from '@/lib/icons'

import type { OverlayNavGroup } from '../overlays/overlay-split-layout'

import { groupCredentialNavigation } from './credential-navigation'

const copy = TRANSLATIONS.en.settings.nav
const link = (id: string, active = false) => ({ id, active, icon: KeyRound, label: id, onSelect: vi.fn() })

describe('credential navigation ownership', () => {
  it('preserves every destination handler and the active vault child inside Credentials', () => {
    const groups: OverlayNavGroup[] = [
      { ...link('providers'), children: [link('pview:accounts'), link('pview:keys'), link('pview:custom-endpoints')] },
      { ...link('vault', true), children: [link('vault:credentials'), link('vault:sources', true)] },
      { ...link('keys'), children: [link('kview:tools'), link('kview:settings')] },
      link('config:safety')
    ]

    const result = groupCredentialNavigation(groups, copy)
    const credentials = result.find(group => group.id === 'keys')!

    expect(result.filter(group => group.active)).toEqual([credentials])
    expect(credentials.children?.filter(child => child.active).map(child => child.id)).toEqual(['vault:sources'])
    expect(result.find(group => group.id === 'providers')?.children).toBe(groups[0].children)
    expect(result.find(group => group.id === 'config:safety')).toBe(groups[3])

    const originalLinks = groups.flatMap(group => group.children ?? [group])
    const regroupedLinks = result.flatMap(group => group.children ?? [group])
    expect(regroupedLinks.map(child => child.id).sort()).toEqual(originalLinks.map(child => child.id).sort())

    for (const original of originalLinks) {
      const destination = regroupedLinks.find(child => child.id === original.id)!
      expect(destination.onSelect).toBe(original.onSelect)
      destination.onSelect()
      expect(original.onSelect).toHaveBeenCalledOnce()
    }
  })

  it('localizes the groups in every bundled language without losing a standalone vault', () => {
    for (const locale of Object.values(TRANSLATIONS)) {
      const providers = link('providers')
      const vault = link('vault', true)
      const result = groupCredentialNavigation([providers, vault], locale.settings.nav)
      expect(result.find(group => group.id === 'providers')?.label).toBe(locale.settings.nav.accountsAndProviders)
      expect(locale.settings.nav.accountsAndProviders).toBeTruthy()
      expect(locale.settings.nav.credentials).toBeTruthy()
      expect(result).toContain(vault)
    }
  })

  it('folds the default-model page into one Models entry at its place, keeping every handler', () => {
    const groups: OverlayNavGroup[] = [
      link('overview'),
      link('config:model', true),
      link('config:safety'),
      { ...link('providers'), children: [link('pview:accounts'), link('pview:keys')] }
    ]

    const result = groupCredentialNavigation(groups, copy)

    expect(result.map(group => group.id)).toEqual(['overview', 'providers', 'config:safety'])
    const models = result[1]
    expect(models.label).toBe(copy.models)
    expect(models.active).toBe(true)
    expect(models.children?.map(child => child.id)).toEqual(['config:model', 'pview:accounts', 'pview:keys'])
    expect(models.children?.[0].label).toBe(copy.defaultModel)
    expect(models.children?.[0].onSelect).toBe(groups[1].onSelect)
    expect(models.onSelect).toBe(groups[1].onSelect)
  })

  it('preserves extra model subpages (fallbacks, auxiliary, moa) when merging with providers', () => {
    const groups: OverlayNavGroup[] = [
      link('overview'),
      {
        ...link('config:model', true),
        children: [
          link('config:model:main', true),
          link('config:model:fallbacks'),
          link('config:model:auxiliary'),
          link('config:model:moa')
        ]
      },
      { ...link('providers'), children: [link('pview:accounts'), link('pview:keys')] }
    ]

    const result = groupCredentialNavigation(groups, copy)
    const models = result.find(group => group.id === 'providers')!

    expect(models.children?.map(child => child.id)).toEqual([
      'config:model',
      'config:model:fallbacks',
      'config:model:auxiliary',
      'config:model:moa',
      'pview:accounts',
      'pview:keys'
    ])
  })

  it('marks Default model active only on its own page, not on Fallbacks, Auxiliary or MoA', () => {
    const activeChildren = (active: string) => {
      const pages = ['config:model:main', 'config:model:fallbacks'].map(id => link(id, id === active))

      return groupCredentialNavigation([{ ...link('config:model', true), children: pages }, link('providers')], copy)
        .flatMap(group => group.children ?? [])
        .filter(child => child.active)
        .map(child => child.label)
    }

    expect(activeChildren('config:model:fallbacks')).toEqual(['config:model:fallbacks'])
    expect(activeChildren('config:model:main')).toEqual([copy.defaultModel])
  })
})
