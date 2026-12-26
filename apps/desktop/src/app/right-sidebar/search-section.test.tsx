import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adapters, type CodeSearchQuery, type CodeSearchResult } from '@/adapters'
import { setCurrentCwd } from '@/store/session'

import { SearchSection } from './search-section'

const result = (path: string): CodeSearchResult => ({
  hits: [{ line: 150, path, text: 'needle' }],
  scannedFiles: 1,
  truncated: false
})

describe('SearchSection', () => {
  const pending: { finish: (value: CodeSearchResult) => void; query: string }[] = []

  beforeEach(() => {
    vi.useFakeTimers()
    pending.length = 0
    setCurrentCwd('/repo')
    vi.spyOn(adapters.codeSearch, 'search').mockImplementation(
      ({ query }: CodeSearchQuery) => new Promise(finish => pending.push({ finish, query }))
    )
  })

  afterEach(() => {
    cleanup()
    setCurrentCwd('')
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('never shows an older search over a newer one, and opens a hit at its line', async () => {
    const onPreviewFile = vi.fn()
    render(<SearchSection onPreviewFile={onPreviewFile} />)
    const input = screen.getByRole('textbox')

    for (const value of ['old', 'needle']) {
      fireEvent.change(input, { target: { value } })
      await act(() => vi.advanceTimersByTimeAsync(200))
    }

    await act(async () => pending[1].finish(result('/repo/new.ts')))
    await act(async () => pending[0].finish(result('/repo/old.ts')))

    expect(screen.queryByText(/old\.ts/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open line 150' }))
    expect(onPreviewFile).toHaveBeenCalledWith('/repo/new.ts', 150)
  })
})
