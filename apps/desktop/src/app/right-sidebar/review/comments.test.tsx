import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '@/i18n'
import { $reviewComments, clearReviewComments, openReviewComment } from '@/store/review-comments'

import { ReviewCommentBox, ReviewCommentTray } from './comments'

const submit = vi.fn(() => true)

vi.mock('@/app/chat/composer/focus', () => ({
  requestComposerSubmit: (...args: unknown[]) => submit(...(args as []))
}))

const wrap = (node: React.ReactNode) =>
  render(
    <I18nProvider configClient={null} initialLocale="en">
      {node}
    </I18nProvider>
  )

describe('review comments UI', () => {
  afterEach(() => {
    cleanup()
    clearReviewComments()
    submit.mockClear()
  })

  it('adds a comment from the box and shows it in the tray', () => {
    openReviewComment({ code: 'let x = 1', line: 12, path: 'src/a.ts', side: 'new' })
    wrap(
      <>
        <ReviewCommentBox path="src/a.ts" />
        <ReviewCommentTray />
      </>
    )

    expect(screen.getByText('Comment on line 12')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('What should change here?'), { target: { value: 'use const' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add comment' }))

    expect(screen.queryByPlaceholderText('What should change here?')).toBeNull()
    expect(screen.getByText('1 comment')).toBeTruthy()
    expect(screen.getByText('a.ts:12')).toBeTruthy()
  })

  it('sends every comment to the agent and clears them', () => {
    $reviewComments.set([{ body: 'use const', code: 'let x', id: '1', line: 3, path: 'a.ts', side: 'new' }])
    wrap(<ReviewCommentTray />)

    fireEvent.click(screen.getByRole('button', { name: 'Ask OLYQA to fix' }))

    expect(submit).toHaveBeenCalledTimes(1)
    expect(String((submit.mock.calls[0] as unknown[])[0])).toContain('### a.ts\n- line 3:')
    expect($reviewComments.get()).toEqual([])
  })

  it('keeps comments when no chat can take them', () => {
    submit.mockReturnValueOnce(false)
    $reviewComments.set([{ body: 'x', code: '', id: '1', line: 1, path: 'a.ts', side: 'new' }])
    wrap(<ReviewCommentTray />)

    fireEvent.click(screen.getByRole('button', { name: 'Ask OLYQA to fix' }))

    expect($reviewComments.get()).toHaveLength(1)
  })
})
