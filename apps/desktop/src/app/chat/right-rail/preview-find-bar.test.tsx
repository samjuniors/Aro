import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { PreviewFindBar } from './preview-find-bar'

it('finds and advances matches in the browser guest and ignores replaced searches', () => {
  const guest = Object.assign(globalThis.document.createElement('div'), {
    findInPage: vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(2),
    stopFindInPage: vi.fn()
  })

  globalThis.document.body.append(guest)

  const { unmount } = render(<PreviewFindBar guest={guest} onClose={vi.fn()} />)

  try {
    const field = screen.getByRole('searchbox', { name: 'Find in page' })
    fireEvent.change(field, { target: { value: 'needle' } })
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true })
    expect(guest.findInPage.mock.calls).toEqual([
      ['needle', { findNext: true, forward: true }],
      ['needle', { findNext: false, forward: false }]
    ])

    act(() => {
      guest.dispatchEvent(
        Object.assign(new Event('found-in-page'), {
          result: { requestId: 2, activeMatchOrdinal: 2, matches: 2 }
        })
      )
      guest.dispatchEvent(
        Object.assign(new Event('found-in-page'), {
          result: { requestId: 1, activeMatchOrdinal: 1, matches: 2 }
        })
      )
    })

    expect(screen.getByText('2/2')).toBeTruthy()
  } finally {
    unmount()
    guest.remove()
  }

  expect(guest.stopFindInPage).toHaveBeenCalledWith('clearSelection')
})
