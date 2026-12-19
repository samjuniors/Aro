import type { ToolCallMessagePartProps } from '@assistant-ui/react'

import { openWorkspaceTab } from '@/app/right-sidebar/store'
import { useI18n } from '@/i18n'
import { setFileBrowserOpen } from '@/store/layout'

import { openThread } from './autopilot'
import { threadFromCreateCall } from './thread-link'

/** In the lead chat, a started thread is one small link, not a tool card.
 *  Clicking it opens the thread in the Threads pane. */
export function ThreadLink({ args, result }: Pick<ToolCallMessagePartProps, 'args' | 'result'>) {
  const { t } = useI18n()
  const thread = threadFromCreateCall(args, result)
  const pendingTitle = typeof args?.title === 'string' ? args.title : ''

  if (!thread) {
    return (
      <span className="my-1 block text-aro-xs text-aro-ink-4" data-aro-thread-link="pending">
        {t.aroAutopilot.link.starting(pendingTitle)}
      </span>
    )
  }

  return (
    <button
      className="my-1 flex max-w-full items-center gap-1.5 text-left text-aro-xs text-aro-ink-3 hover:text-aro-ink"
      data-aro-thread-link=""
      onClick={() => {
        setFileBrowserOpen(true)
        openWorkspaceTab('threads')
        openThread(thread.id)
      }}
      type="button"
    >
      <span aria-hidden="true">↳</span>
      <span className="truncate underline decoration-aro-line-strong underline-offset-2">{thread.title}</span>
    </button>
  )
}
