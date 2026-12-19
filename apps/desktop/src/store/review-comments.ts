import { atom } from 'nanostores'

import { $selectedStoredSessionId } from './session'

/** A note the user left on one diff line in the review pane. */
export interface ReviewComment {
  body: string
  /** The changed line's text, quoted back to the agent so it can find the spot
   *  even after the file moved on. */
  code: string
  id: string
  line: number
  path: string
  side: 'new' | 'old'
}

export interface ReviewCommentTarget {
  code: string
  line: number
  path: string
  side: 'new' | 'old'
}

// shortcut: in-memory only, a reload drops unsent comments; persist per repo if users ask.
export const $reviewComments = atom<ReviewComment[]>([])
/** The line whose comment box is open, if any. */
export const $reviewCommentTarget = atom<ReviewCommentTarget | null>(null)

let seq = 0

// Comments carry file paths from one chat's repo; switching chats drops them so they can't be sent to another.
$selectedStoredSessionId.listen(() => clearReviewComments())

export function openReviewComment(target: ReviewCommentTarget) {
  $reviewCommentTarget.set(target)
}

export function closeReviewComment() {
  $reviewCommentTarget.set(null)
}

export function addReviewComment(body: string) {
  const target = $reviewCommentTarget.get()
  const text = body.trim()

  if (!target || !text) {
    return
  }

  seq += 1
  $reviewComments.set([...$reviewComments.get(), { ...target, body: text, id: `rc-${seq}` }])
  $reviewCommentTarget.set(null)
}

export function removeReviewComment(id: string) {
  $reviewComments.set($reviewComments.get().filter(comment => comment.id !== id))
}

export function clearReviewComments() {
  $reviewComments.set([])
  $reviewCommentTarget.set(null)
}

/** One message the agent can act on: every comment with its file, line and the
 *  quoted code, grouped by file in the order they were written. */
export function formatReviewForAgent(comments: ReviewComment[], intro: string): string {
  const byFile = new Map<string, ReviewComment[]>()

  for (const comment of comments) {
    byFile.set(comment.path, [...(byFile.get(comment.path) ?? []), comment])
  }

  const sections = [...byFile].map(([path, items]) =>
    [
      `### ${path}`,
      ...items.map(item => {
        const where = item.side === 'old' ? `removed line ${item.line}` : `line ${item.line}`
        const quoted = item.code.trim() ? `\n  > \`${item.code.trim()}\`` : ''

        return `- ${where}:${quoted}\n  ${item.body.replace(/\n/g, '\n  ')}`
      })
    ].join('\n')
  )

  return [intro, '', ...sections].join('\n')
}
