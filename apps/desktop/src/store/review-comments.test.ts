import { beforeEach, describe, expect, it } from 'vitest'

import {
  $reviewComments,
  $reviewCommentTarget,
  addReviewComment,
  clearReviewComments,
  formatReviewForAgent,
  openReviewComment,
  removeReviewComment
} from './review-comments'
import { $selectedStoredSessionId } from './session'

describe('review comments', () => {
  beforeEach(() => clearReviewComments())

  it('drops unsent comments when another chat is selected', () => {
    openReviewComment({ code: 'x', line: 1, path: 'src/a.ts', side: 'new' })
    addReviewComment('rename')
    $selectedStoredSessionId.set('other-chat')
    expect($reviewComments.get()).toEqual([])
  })

  it('adds a comment to the open line and closes the box', () => {
    openReviewComment({ code: 'const a = 1', line: 4, path: 'src/a.ts', side: 'new' })
    addReviewComment('  use let  ')
    expect($reviewComments.get()).toMatchObject([{ body: 'use let', line: 4, path: 'src/a.ts' }])
    expect($reviewCommentTarget.get()).toBeNull()
  })

  it('ignores empty text and a missing target', () => {
    addReviewComment('nothing open')
    openReviewComment({ code: '', line: 1, path: 'a', side: 'new' })
    addReviewComment('   ')
    expect($reviewComments.get()).toEqual([])
  })

  it('removes one comment', () => {
    openReviewComment({ code: '', line: 1, path: 'a', side: 'new' })
    addReviewComment('x')
    removeReviewComment($reviewComments.get()[0].id)
    expect($reviewComments.get()).toEqual([])
  })

  it('formats comments grouped by file with quoted code', () => {
    const text = formatReviewForAgent(
      [
        { body: 'rename', code: ' foo() ', id: '1', line: 3, path: 'a.ts', side: 'new' },
        { body: 'why gone?\nkeep it', code: 'bar()', id: '2', line: 9, path: 'b.ts', side: 'old' },
        { body: 'typo', code: '', id: '3', line: 5, path: 'a.ts', side: 'new' }
      ],
      'Fix these:'
    )

    expect(text).toBe(
      [
        'Fix these:',
        '',
        '### a.ts',
        '- line 3:\n  > `foo()`\n  rename',
        '- line 5:\n  typo',
        '### b.ts',
        '- removed line 9:\n  > `bar()`\n  why gone?\n  keep it'
      ].join('\n')
    )
  })
})
