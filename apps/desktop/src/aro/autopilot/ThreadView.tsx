import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'

import { pluginRest } from '@/api/plugins'
import { IconArrowUp, IconBranch, IconCheck, IconChevronDown, IconChevronLeft, IconFile, IconStop } from '@/aro/Icons'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { notifyError } from '@/store/notifications'

import { AUTOPILOT_PLUGIN, boardPath, closeThread } from './autopilot'
import {
  activeRunId,
  activity,
  type ActivityItem,
  latestSteps,
  prLinks,
  type ThreadDetail,
  type ThreadStep
} from './thread-detail'
import { threadGroupFor } from './threads'

const kanban = <T,>(path: string, method?: string, body?: unknown) =>
  pluginRest<T>(AUTOPILOT_PLUGIN, boardPath(path), method ? { method, body } : {})

/** One thread: its checklist, what happened, what it made, and a box to talk
 *  to it. Talking is a comment on the task; on a waiting thread it also lets
 *  the thread continue. */
export function ThreadView({ id }: { id: string }) {
  const { t } = useI18n()
  const a = t.aroAutopilot
  const queryClient = useQueryClient()
  const queryKey = ['autopilot', 'thread', id]

  const { data, error } = useQuery({
    queryKey,
    queryFn: () => kanban<ThreadDetail>(`/tasks/${encodeURIComponent(id)}`),
    refetchInterval: 4000
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey })
    void queryClient.invalidateQueries({ queryKey: ['autopilot', 'board'] })
  }

  const act = async (work: () => Promise<unknown>) => {
    try {
      await work()
    } catch (err) {
      notifyError(err, a.thread.actionFailed)
    } finally {
      refresh()
    }
  }

  // A malformed reply (old backend, proxy page) reads as a load failure, not a crash.
  if (!data?.task) {
    return (
      <div className="p-3">
        <BackButton label={a.thread.back} />
        {error || data ? <span className="mt-3 block text-aro-sm text-aro-ink-3">{a.loadFailed}</span> : null}
      </div>
    )
  }

  const group = threadGroupFor(data.task.status)

  // Talking to a thread is a comment; a waiting thread also gets to continue.
  const send = (text: string) =>
    act(async () => {
      await kanban(`/tasks/${encodeURIComponent(id)}/comments`, 'POST', { body: text, author: 'you' })

      if (group === 'waiting') {
        await kanban(`/tasks/${encodeURIComponent(id)}`, 'PATCH', { status: 'ready' })
      }
    })

  const runId = activeRunId(data)
  const prs = prLinks(data)
  const files = data.attachments ?? []

  return (
    <div className="flex h-full min-h-0 flex-col" data-aro-thread-view="">
      <header className="flex items-center gap-2 border-b border-aro-line-soft px-3 py-2">
        <BackButton label={a.thread.back} />
        <div className="min-w-0 flex-1">
          <span className="block truncate text-aro-sm font-medium text-aro-ink">{data.task.title}</span>
          <span className="block text-aro-xs text-aro-ink-3">
            {a.groups[group]}
            {data.task.branch_name ? ` · ${data.task.branch_name}` : ''}
          </span>
        </div>
        {runId != null ? (
          <button
            className="flex items-center gap-1 rounded-control border border-aro-line px-2 py-1 text-aro-xs text-aro-ink-2 hover:bg-aro-hover"
            onClick={() =>
              void act(() => kanban(`/runs/${runId}/terminate`, 'POST', { reason: 'Stopped from Autopilot' }))
            }
            type="button"
          >
            <IconStop size={11} />
            {a.thread.stop}
          </button>
        ) : null}
        {group === 'review' ? (
          <button
            className="flex items-center gap-1 rounded-control bg-aro-ink px-2 py-1 text-aro-xs font-medium text-aro-bg"
            onClick={() => void act(() => kanban(`/tasks/${encodeURIComponent(id)}`, 'PATCH', { status: 'done' }))}
            type="button"
          >
            <IconCheck size={11} />
            {a.thread.resolve}
          </button>
        ) : null}
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <Checklist steps={latestSteps(data.events)} />
        {data.task.body ? <p className="m-0 text-aro-sm leading-relaxed text-aro-ink-2">{data.task.body}</p> : null}
        <ol className="space-y-2">
          {activity(data).map(item => (
            <ActivityRow item={item} key={item.key} />
          ))}
        </ol>
      </div>

      <Outputs files={files.map(f => f.filename)} prs={prs} />
      {data.task.branch_name && prs.length === 0 && group !== 'resolved' ? (
        <BranchBar branch={data.task.branch_name} onAsk={send} />
      ) : null}
      <ThreadComposer onSend={send} waiting={group === 'waiting'} />
    </div>
  )
}

function BackButton({ label }: { label: string }) {
  return (
    <button
      aria-label={label}
      className="flex size-6 shrink-0 items-center justify-center rounded-control text-aro-ink-3 hover:bg-aro-hover hover:text-aro-ink"
      onClick={closeThread}
      type="button"
    >
      <IconChevronLeft size={14} />
    </button>
  )
}

const STEP_MARK: Record<ThreadStep['state'], string> = {
  done: 'border-aro-mint bg-aro-mint',
  doing: 'border-aro-sky',
  todo: 'border-aro-line-strong',
  blocked: 'border-aro-amber bg-aro-amber'
}

function Checklist({ steps }: { steps: ThreadStep[] }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(true)

  if (steps.length === 0) {
    return null
  }

  const done = steps.filter(s => s.state === 'done').length

  return (
    <section className="rounded-panel border border-aro-line-soft bg-aro-raise px-3 py-2" data-aro-thread-checklist="">
      <button className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(v => !v)} type="button">
        <span className="text-aro-xs font-medium text-aro-ink-2">
          {t.aroAutopilot.thread.checklist(done, steps.length)}
        </span>
        <span className="h-1 flex-1 overflow-hidden rounded-control bg-aro-track">
          <span className="block h-full bg-aro-mint" style={{ width: `${(done / steps.length) * 100}%` }} />
        </span>
      </button>
      {open ? (
        <ul className="mt-2 space-y-1">
          {steps.map((step, i) => (
            <li className="flex items-start gap-2 text-aro-sm" key={`${i}-${step.text}`}>
              <span
                aria-hidden="true"
                className={cn(
                  'mt-[5px] size-2.5 shrink-0 rounded-control border',
                  STEP_MARK[step.state],
                  step.state === 'doing' && 'animate-pulse'
                )}
              />
              <span className={cn('min-w-0', step.state === 'done' ? 'text-aro-ink-3 line-through' : 'text-aro-ink')}>
                {step.text}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const { t } = useI18n()
  const labels = t.aroAutopilot.thread.events

  if (item.kind === 'comment') {
    return (
      <li className="text-aro-sm leading-relaxed">
        <span className="block text-aro-xs font-medium text-aro-ink-3">{item.author}</span>
        <span className="block whitespace-pre-wrap text-aro-ink">{item.text}</span>
      </li>
    )
  }

  return (
    <li className={cn('text-aro-xs', item.kind === 'blocked' ? 'text-aro-amber-fg' : 'text-aro-ink-3')}>
      {labels[item.kind]}
      {item.text ? `: ${item.text}` : ''}
    </li>
  )
}

function Outputs({ files, prs }: { files: string[]; prs: string[] }) {
  const { t } = useI18n()
  const a = t.aroAutopilot.thread
  const [open, setOpen] = useState(false)

  if (files.length === 0 && prs.length === 0) {
    return null
  }

  const chip =
    'flex items-center gap-1 rounded-control border border-aro-line-soft px-2 py-0.5 text-aro-xs text-aro-ink-2 hover:bg-aro-hover'

  return (
    <div className="relative flex flex-wrap justify-center gap-1.5 px-3 py-1.5" data-aro-thread-outputs="">
      {files.length > 0 ? (
        <button className={chip} onClick={() => setOpen(v => !v)} type="button">
          <IconFile size={11} />
          {a.artifacts(files.length)}
        </button>
      ) : null}
      {prs.map(url => (
        <a className={chip} href={url} key={url} rel="noreferrer" target="_blank">
          <IconBranch size={11} />#{url.split('/').pop()}
        </a>
      ))}
      {open ? (
        <ul className="absolute bottom-full left-3 mb-1 max-w-[280px] rounded-overlay border border-aro-line bg-aro-overlay p-1 shadow-aro-e1">
          {files.map(entry => (
            <li className="truncate rounded-control px-2 py-1 text-aro-xs text-aro-ink-2" key={entry}>
              {entry}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function ThreadComposer({ onSend, waiting }: { onSend: (text: string) => Promise<void>; waiting: boolean }) {
  const { t } = useI18n()
  const a = t.aroAutopilot.thread
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event?: FormEvent) => {
    event?.preventDefault()
    const body = text.trim()

    if (!body || busy) {
      return
    }

    setBusy(true)
    await onSend(body)
    setText('')
    setBusy(false)
  }

  return (
    <form className="p-3 pt-1.5" onSubmit={e => void submit(e)}>
      <div className="flex items-end gap-2 rounded-panel border border-aro-line bg-aro-sunken px-2.5 py-2 focus-within:border-aro-line-strong">
        <textarea
          aria-label={a.messageLabel}
          className="max-h-32 min-h-[20px] flex-1 cursor-text resize-none bg-transparent text-aro-sm text-aro-ink outline-none placeholder:text-aro-ink-4"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void submit()
            }
          }}
          placeholder={waiting ? a.answerPlaceholder : a.messagePlaceholder}
          rows={1}
          value={text}
        />
        <button
          aria-label={waiting ? a.sendAndContinue : a.send}
          className="flex size-6 shrink-0 items-center justify-center rounded-control bg-aro-ink text-aro-bg disabled:opacity-40"
          disabled={!text.trim() || busy}
          type="submit"
        >
          <IconArrowUp size={12} />
        </button>
      </div>
    </form>
  )
}

/** The thread's branch with Create PR, like the branch bar in a Claude thread.
 *  Creating asks the thread's worker to open the PR (it owns the worktree). */
function BranchBar({ branch, onAsk }: { branch: string; onAsk: (text: string) => Promise<void> }) {
  const { t } = useI18n()
  const a = t.aroAutopilot.thread

  return (
    <div
      className="mx-3 mb-1 flex items-center gap-2 rounded-panel border border-aro-line-soft bg-aro-raise py-1 pr-1 pl-3"
      data-aro-thread-branch=""
    >
      <IconBranch className="shrink-0 text-aro-ink-3" size={13} />
      <span className="min-w-0 flex-1 truncate font-aro-mono text-aro-xs text-aro-ink-2">{branch}</span>
      <div className="flex shrink-0 overflow-hidden rounded-control border border-aro-line">
        <button
          className="px-2 py-1 text-aro-xs font-medium text-aro-ink hover:bg-aro-hover"
          onClick={() => void onAsk(a.createPrPrompt(branch, false))}
          type="button"
        >
          {a.createPr}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              aria-label={a.prOptions}
              className="border-l border-aro-line px-1 text-aro-ink-3 hover:bg-aro-hover"
              type="button"
            >
              <IconChevronDown size={12} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void onAsk(a.createPrPrompt(branch, false))}>
              {a.createPr}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void onAsk(a.createPrPrompt(branch, true))}>
              {a.createDraftPr}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void navigator.clipboard?.writeText(branch)}>
              {a.copyBranch}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
