import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { requestComposerSubmit } from '@/app/chat/composer/focus'
import { IconX } from '@/aro/Icons'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { isSubmitEnter } from '@/lib/ime'
import { notifyError } from '@/store/notifications'
import { $reviewScopeTarget } from '@/store/review'
import {
  $reviewComments,
  $reviewCommentTarget,
  addReviewComment,
  clearReviewComments,
  closeReviewComment,
  formatReviewForAgent,
  removeReviewComment
} from '@/store/review-comments'

/** The box under the diff for the line whose gutter "+" was pressed. */
export function ReviewCommentBox({ path }: { path: string }) {
  const { t } = useI18n()
  const rp = t.aroReviewPane
  const target = useStore($reviewCommentTarget)
  const [text, setText] = useState('')

  if (!target || target.path !== path) {
    return null
  }

  const submit = () => {
    addReviewComment(text)
    setText('')
  }

  const cancel = () => {
    closeReviewComment()
    setText('')
  }

  return (
    <div className="aro-review-comment-box mx-2 mb-2 flex shrink-0 flex-col gap-1.5 rounded-(--aro-radius-control) border border-aro-line bg-aro-raise p-2">
      <div className="flex min-w-0 items-center gap-2 text-aro-xs text-aro-ink-3">
        <span className="shrink-0 font-medium text-aro-ink-2">
          {target.side === 'old' ? rp.commentOnRemovedLine(target.line) : rp.commentOnLine(target.line)}
        </span>
        {target.code.trim() && (
          <code className="min-w-0 truncate font-aro-mono text-aro-ink-4">{target.code.trim()}</code>
        )}
      </div>
      <Textarea
        autoFocus
        className="field-sizing-content max-h-40 min-h-12 resize-none"
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            cancel()
          } else if ((event.metaKey || event.ctrlKey) && isSubmitEnter(event)) {
            event.preventDefault()
            submit()
          }
        }}
        placeholder={rp.commentPlaceholder}
        size="sm"
        value={text}
      />
      <div className="flex justify-end gap-1.5">
        <Button onClick={cancel} size="sm" variant="ghost">
          {rp.cancelComment}
        </Button>
        <Button disabled={!text.trim()} onClick={submit} size="sm">
          {rp.addComment}
        </Button>
      </div>
    </div>
  )
}

/** Pending comments, sent to the agent together as one review. */
export function ReviewCommentTray() {
  const { t } = useI18n()
  const rp = t.aroReviewPane
  const comments = useStore($reviewComments)
  const scopeTarget = useStore($reviewScopeTarget)

  if (comments.length === 0) {
    return null
  }

  const send = () => {
    if (requestComposerSubmit(formatReviewForAgent(comments, rp.fixPrompt), { target: scopeTarget })) {
      clearReviewComments()
    } else {
      notifyError(new Error(t.statusStack.coding.agentShipUnavailable), rp.askAroToFix)
    }
  }

  return (
    <div
      className="aro-review-tray mx-2 mt-1.5 flex shrink-0 flex-col gap-1 border-t border-aro-line-soft pt-1.5"
      data-slot="review-comment-tray"
    >
      <div className="flex items-center justify-between text-aro-xs">
        <span className="font-medium text-aro-ink-2">{rp.commentsCount(comments.length)}</span>
        <button className="text-aro-ink-4 hover:text-aro-ink" onClick={clearReviewComments} type="button">
          {rp.clearComments}
        </button>
      </div>
      <ul className="scroll-thin flex max-h-28 flex-col gap-0.5 overflow-y-auto">
        {comments.map(comment => (
          <li
            className="aro-review-tray-item group flex min-w-0 items-start gap-2 rounded-(--aro-radius-control) px-1.5 py-1 text-aro-xs hover:bg-aro-hover"
            key={comment.id}
          >
            <span className="shrink-0 font-aro-mono text-aro-ink-4 tabular-nums">
              {`${comment.path.split(/[\\/]/).pop() || comment.path}:${comment.line}`}
            </span>
            <span className="min-w-0 flex-1 truncate text-aro-ink-2">{comment.body}</span>
            <Tip label={rp.removeComment}>
              <button
                aria-label={rp.removeComment}
                className="shrink-0 text-aro-ink-4 opacity-0 transition-opacity group-hover:opacity-100 hover:text-aro-ink focus-visible:opacity-100"
                onClick={() => removeReviewComment(comment.id)}
                type="button"
              >
                <IconX size={11} />
              </button>
            </Tip>
          </li>
        ))}
      </ul>
      <Button className="w-full" onClick={send} size="sm">
        {rp.askAroToFix}
      </Button>
    </div>
  )
}
