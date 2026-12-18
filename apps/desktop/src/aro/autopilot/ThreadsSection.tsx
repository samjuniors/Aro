import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { pluginRest } from '@/api/plugins'
import { IconLayers } from '@/aro/Icons'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { notifyError } from '@/store/notifications'

import { $autopilotEnabled, $autopilotProject, $openThreadId, AUTOPILOT_PLUGIN, boardPath, enableAutopilot, openThread } from './autopilot'
import { groupThreads, type ThreadBoard, type ThreadGroupId } from './threads'
import { ThreadView } from './ThreadView'

const DOT: Record<ThreadGroupId, string> = {
  review: 'text-aro-mint',
  waiting: 'text-aro-amber',
  working: 'text-aro-sky animate-pulse',
  resolved: 'text-aro-ink-4'
}

/** The Threads pane: every piece of work the lead chat started, grouped by
 *  what it needs from you. Data is the Kanban board; it polls while open. */
export function ThreadsSection() {
  const enabled = useStore($autopilotEnabled)
  const openId = useStore($openThreadId)

  if (!enabled) {
    return <ThreadsSetup />
  }

  return openId ? <ThreadView id={openId} /> : <ThreadList />
}

export function ThreadsSetup() {
  const { t } = useI18n()
  const a = t.aroAutopilot
  const [busy, setBusy] = useState(false)

  const turnOn = async () => {
    setBusy(true)

    try {
      await enableAutopilot()
    } catch (error) {
      notifyError(error, a.enableFailed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-6 text-center" data-aro-threads-setup="">
      <div className="flex size-11 items-center justify-center rounded-overlay border border-aro-line-soft bg-aro-raise text-aro-ink-3 shadow-aro-e1">
        <IconLayers size={20} />
      </div>
      <h3 className="mt-3 font-aro-display text-aro-md font-semibold text-aro-ink">{a.setupTitle}</h3>
      <p className="mt-1 max-w-[260px] text-aro-sm leading-relaxed text-aro-ink-3">{a.setupText}</p>
      <button
        className="mt-4 rounded-control bg-aro-ink px-3 py-1.5 text-aro-sm font-medium text-aro-bg disabled:opacity-60"
        disabled={busy}
        onClick={() => void turnOn()}
        type="button"
      >
        {busy ? a.enabling : a.enable}
      </button>
    </div>
  )
}

function ThreadList() {
  const { t } = useI18n()
  const a = t.aroAutopilot

  const slug = useStore($autopilotProject)?.slug ?? 'default'

  const { data, error, isPending } = useQuery({
    queryKey: ['autopilot', 'board', slug],
    queryFn: () => pluginRest<ThreadBoard>(AUTOPILOT_PLUGIN, boardPath('/board')),
    // shortcut: polls instead of the kanban events socket; switch to it if 5s feels slow.
    refetchInterval: 5000
  })

  const groups = groupThreads(data)

  if (error && !data) {
    return <p className="p-4 text-aro-sm text-aro-ink-3">{a.loadFailed}</p>
  }

  if (isPending) {
    return null
  }

  if (groups.length === 0) {
    return (
      <div className="p-5 text-aro-sm leading-relaxed text-aro-ink-3" data-aro-threads-empty="">
        <p className="font-medium text-aro-ink">{a.emptyTitle}</p>
        <p className="mt-1">{a.emptyText}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 overflow-y-auto p-3" data-aro-threads="">
      {groups.map(group => (
        <section key={group.id}>
          <h4 className="mb-1 flex items-center gap-2 px-1 text-aro-xs font-medium text-aro-ink-3">
            {a.groups[group.id]}
            <span className="font-aro-mono text-aro-ink-4">{group.threads.length}</span>
          </h4>
          <ul>
            {group.threads.map(thread => (
              <li key={thread.id}>
                <button
                  className="flex w-full items-start gap-2 rounded-control px-1 py-1.5 text-left hover:bg-aro-hover"
                  onClick={() => openThread(thread.id)}
                  type="button"
                >
                <svg aria-hidden="true" className={cn('mt-[7px] size-1.5 shrink-0', DOT[group.id])} viewBox="0 0 6 6">
                  <circle cx="3" cy="3" fill="currentColor" r="3" />
                </svg>
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-aro-sm text-aro-ink">{thread.title}</span>
                  {thread.latest_summary ? (
                    <span className="block truncate text-aro-xs text-aro-ink-3">{thread.latest_summary}</span>
                  ) : null}
                </div>
                {thread.progress ? (
                  <span className="shrink-0 font-aro-mono text-aro-xs text-aro-ink-4">
                    {a.progress(thread.progress.done, thread.progress.total)}
                  </span>
                ) : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
