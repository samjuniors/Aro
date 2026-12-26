import { describe, expect, it } from 'vitest'

import { Globe } from '@/lib/icons'

import type { OverlayNavGroup } from '../overlays/overlay-split-layout'

import { hideUnusedSettings } from './hidden-settings'

const link = (id: string, active = false) => ({ active, icon: Globe, id, label: id, onSelect: () => undefined })

const groups = (active = ''): OverlayNavGroup[] => [
    link('gateway', active === 'gateway'),
    { ...link('keys'), children: [link('kview:tools'), link('kview:settings', active === 'kview:settings')] },
    { ...link('keybinds'), children: [link('keybinds:shortcuts'), link('keybinds:screen-capture')] }
]

const ids = (list: OverlayNavGroup[]) => list.flatMap(group => [group.id, ...(group.children ?? []).map(c => c.id)])
const local = { remoteInUse: false, screenCapture: false }

describe('hideUnusedSettings', () => {
  it('drops unused pages but always lists the page being viewed', () => {
    expect(ids(hideUnusedSettings(groups(), local))).toEqual(['keys', 'kview:tools', 'keybinds', 'keybinds:shortcuts'])
    expect(ids(hideUnusedSettings(groups('gateway'), local))).toContain('gateway')
    expect(ids(hideUnusedSettings(groups('kview:settings'), local))).toContain('kview:settings')
  })

  it('lists connection and capture pages where they apply', () => {
    const shown = ids(hideUnusedSettings(groups(), { remoteInUse: true, screenCapture: true }))

    expect(shown).toEqual(expect.arrayContaining(['gateway', 'keybinds:screen-capture']))
  })
})
