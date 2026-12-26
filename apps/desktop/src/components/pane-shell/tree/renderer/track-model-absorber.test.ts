import { describe, expect, it } from 'vitest'

import type { Contribution } from '@/contrib/types'

import { allFixedAbsorberIndex, fixedTrackSize } from './track-model'

describe('allFixedAbsorberIndex', () => {
  it('picks the last uncapped track', () => {
    // terminal (uncapped height) + logs (uncapped) → logs absorbs
    const growable = [0, 1]
    const max = (i: number) => (i === 0 ? '80vh' : undefined)

    expect(allFixedAbsorberIndex(growable, max)).toBe(1)
  })

  it('skips a capped last track and picks an earlier uncapped one', () => {
    // uncapped tool panel + capped files rail at the end of a column
    const growable = [0, 1]
    const max = (i: number) => (i === 1 ? '20rem' : undefined)

    expect(allFixedAbsorberIndex(growable, max)).toBe(0)
  })

  it('refuses to absorb when every fixed track is capped (review/files rail)', () => {
    // Default right rail: review | preview | files — all declare maxWidth.
    // Promoting any of them to grow-1 dropped the clamp and ballooned ⌘G/⌘J.
    const growable = [0, 1, 2]
    const max = () => '20rem'

    expect(allFixedAbsorberIndex(growable, max)).toBe(-1)
  })

  it('refuses a lone capped sidebar', () => {
    // ⌘G alone: only review is visible in the rail — must stay at 237px / max 20rem.
    expect(allFixedAbsorberIndex([0], () => '20rem')).toBe(-1)
  })
})

describe('fixedTrackSize', () => {
  const sizeWith = (pageData: Record<string, unknown>) =>
    fixedTrackSize({ active: 'page', id: 'side', panes: ['files', 'page'], type: 'group' }, 'row', {
      overrides: {},
      paneFor: id =>
        ({ area: 'panes', data: id === 'files' ? { placement: 'right', width: '400px' } : pageData, id }) as Contribution,
      paneGone: () => false
    })

  it('keeps a side panel at its width when a guest page docks into it', () => {
    expect(sizeWith({ guest: true, placement: 'main' })).toBe('400px')
    expect(sizeWith({ placement: 'main' })).toBeNull()
  })
})
