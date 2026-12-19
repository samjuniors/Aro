import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { pluginRest } from '@/api/plugins'
import {
  IconBook,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconFolder,
  IconLayers,
  IconList,
  IconSearch,
  IconSpinner
} from '@/aro/Icons'
import { useI18n } from '@/i18n'
import { relativeTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { notifyError } from '@/store/notifications'

import {
  $autopilotEnabled,
  $autopilotProject,
  $openThreadId,
  AUTOPILOT_PLUGIN,
  boardPath,
  enableAutopilot,
  openThread,
  saveProjectInstructions
} from './autopilot'
import { filterThreadGroups, groupThreads, type ThreadBoard, type ThreadGroupId } from './threads'
import { ThreadView } from './ThreadView'

/** The Threads pane: every piece of work the lead chat started, grouped by
 *  what it needs from you. Data is the Kanban board; it polls while open. */
export function ThreadsSection() {
  const enabled = useStore($autopilotEnabled)
  const openId = useStore($openThreadId)

  if (!enabled) {
    return <ThreadsSetup />
  }

  return openId ? <ThreadView id={openId} /> : <ProjectPanel />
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
    <div
      className="flex h-full min-h-[260px] flex-col items-center justify-center p-6 text-center"
      data-aro-threads-setup=""
    >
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

type PanelTab = 'context' | 'threads'

/** Threads | Context, like the side panel of a Claude project. */
function ProjectPanel() {
  const { t } = useI18n()
  const p = t.aroAutopilot.panel
  const [tab, setTab] = useState<PanelTab>('threads')

  return (
    <div className="flex h-full min-h-0 flex-col" data-aro-project-panel="">
      <div className="flex items-center gap-1 px-3 pt-3" role="tablist">
        {(['threads', 'context'] as const).map(id => (
          <button
            aria-selected={tab === id}
            className={cn(
              'flex items-center gap-1.5 rounded-control px-2.5 py-1 text-aro-sm duration-aro-fast',
              tab === id ? 'bg-aro-hover font-medium text-aro-ink' : 'text-aro-ink-3 hover:text-aro-ink'
            )}
            key={id}
            onClick={() => setTab(id)}
            role="tab"
            type="button"
          >
            {id === 'threads' ? <IconList size={14} /> : <IconBook size={14} />}
            {p[id]}
          </button>
        ))}
      </div>
      {tab === 'threads' ? <ThreadList /> : <ProjectContext />}
    </div>
  )
}

function StatusIcon({ group }: { group: ThreadGroupId }) {
  const cls = 'mt-[3px] size-3.5 shrink-0'

  if (group === 'working') {
    return <IconSpinner className={cn(cls, 'animate-spin text-aro-ink-3')} size={14} />
  }

  if (group === 'resolved') {
    return <IconCheck className={cn(cls, 'text-aro-ink-4')} size={14} />
  }

  // Waiting on you: dashed ring; ready for review: solid dot.
  return (
    <svg
      aria-hidden="true"
      className={cn(cls, group === 'waiting' ? 'text-aro-amber' : 'text-aro-mint')}
      viewBox="0 0 14 14"
    >
      {group === 'waiting' ? (
        <circle cx="7" cy="7" fill="none" r="5.5" stroke="currentColor" strokeDasharray="2 2" strokeWidth="1.4" />
      ) : (
        <circle cx="7" cy="7" fill="currentColor" r="3.5" />
      )}
    </svg>
  )
}

const shortAge = (seconds?: number) => (seconds ? relativeTime(seconds * 1000) : '')

function ThreadList() {
  const { t } = useI18n()
  const a = t.aroAutopilot
  const [query, setQuery] = useState('')
  // Resolved starts folded, like Claude's "Resolved · 12 >".
  const [folded, setFolded] = useState<Partial<Record<ThreadGroupId, boolean>>>({ resolved: true })

  const slug = useStore($autopilotProject)?.slug ?? 'default'

  const { data, error, isPending } = useQuery({
    queryKey: ['autopilot', 'board', slug],
    queryFn: () => pluginRest<ThreadBoard>(AUTOPILOT_PLUGIN, boardPath('/board')),
    // shortcut: polls instead of the kanban events socket; switch to it if 5s feels slow.
    refetchInterval: 5000
  })

  const all = groupThreads(data)
  const groups = filterThreadGroups(all, query)

  if (error && !data) {
    return <p className="p-4 text-aro-sm text-aro-ink-3">{a.loadFailed}</p>
  }

  if (isPending) {
    return null
  }

  if (all.length === 0) {
    return (
      <div className="p-5 text-aro-sm leading-relaxed text-aro-ink-3" data-aro-threads-empty="">
        <p className="font-medium text-aro-ink">{a.emptyTitle}</p>
        <p className="mt-1">{a.emptyText}</p>
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3" data-aro-threads="">
      <label className="mt-3 flex items-center gap-2 rounded-control border border-aro-line-soft bg-aro-raise px-2.5 py-1.5 text-aro-ink-3">
        <IconSearch size={14} />
        <input
          aria-label={a.panel.search}
          className="min-w-0 flex-1 bg-transparent text-aro-sm text-aro-ink outline-none placeholder:text-aro-ink-4"
          onChange={event => setQuery(event.target.value)}
          placeholder={a.panel.search}
          value={query}
        />
      </label>
      {groups.length === 0 ? <p className="px-1 pt-4 text-aro-sm text-aro-ink-3">{a.panel.noMatch}</p> : null}
      {groups.map(group => {
        const isFolded = Boolean(folded[group.id]) && !query

        return (
          <section className="mt-4" key={group.id}>
            <button
              aria-expanded={!isFolded}
              className="mb-1 flex items-center gap-1 px-1 text-aro-xs font-medium text-aro-ink-3 hover:text-aro-ink"
              onClick={() => setFolded(f => ({ ...f, [group.id]: !isFolded }))}
              type="button"
            >
              {a.groups[group.id]} · {group.threads.length}
              {isFolded ? <IconChevronRight size={11} /> : <IconChevronDown size={11} />}
            </button>
            {isFolded ? null : (
              <ul>
                {group.threads.map(thread => (
                  <li key={thread.id}>
                    <button
                      className="flex w-full items-start gap-2.5 rounded-control px-1.5 py-2 text-left hover:bg-aro-hover"
                      onClick={() => openThread(thread.id)}
                      type="button"
                    >
                      <StatusIcon group={group.id} />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-aro-sm text-aro-ink">{thread.title}</span>
                        {thread.latest_summary ? (
                          <span className="block truncate text-aro-xs text-aro-ink-3">{thread.latest_summary}</span>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-aro-xs text-aro-ink-4">
                        {thread.progress
                          ? a.progress(thread.progress.done, thread.progress.total)
                          : shortAge(thread.created_at)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** The project's Instructions (sent to the lead chat) and its folder. */
function ProjectContext() {
  const { t } = useI18n()
  const p = t.aroAutopilot.panel
  const project = useStore($autopilotProject)
  const [draft, setDraft] = useState<null | string>(null)
  const [saving, setSaving] = useState(false)

  if (!project) {
    return <p className="p-4 text-aro-sm text-aro-ink-3">{p.noProject}</p>
  }

  const save = async () => {
    setSaving(true)

    try {
      await saveProjectInstructions(draft ?? '')
      setDraft(null)
    } catch (error) {
      notifyError(error, p.saveFailed)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3" data-aro-project-context="">
      <section className="rounded-panel border border-aro-line-soft bg-aro-raise p-3">
        <h4 className="text-aro-sm font-medium text-aro-ink">{p.instructions}</h4>
        {draft === null ? (
          <button
            className="mt-1 block w-full whitespace-pre-wrap text-left text-aro-sm text-aro-ink-3 hover:text-aro-ink"
            onClick={() => setDraft(project.description ?? '')}
            type="button"
          >
            {project.description?.trim() || p.instructionsEmpty}
          </button>
        ) : (
          <>
            <textarea
              autoFocus
              className="mt-2 min-h-24 w-full resize-y rounded-control border border-aro-line-soft bg-aro-bg p-2 text-aro-sm text-aro-ink outline-none placeholder:text-aro-ink-4"
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => event.key === 'Escape' && setDraft(null)}
              placeholder={p.instructionsPlaceholder}
              value={draft}
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                className="rounded-control px-2.5 py-1 text-aro-sm text-aro-ink-3 hover:bg-aro-hover"
                onClick={() => setDraft(null)}
                type="button"
              >
                {p.cancel}
              </button>
              <button
                className="rounded-control bg-aro-ink px-2.5 py-1 text-aro-sm font-medium text-aro-bg disabled:opacity-60"
                disabled={saving}
                onClick={() => void save()}
                type="button"
              >
                {p.save}
              </button>
            </div>
          </>
        )}
      </section>
      <section className="flex items-center gap-3 px-1">
        <IconFolder className="shrink-0 text-aro-ink-3" size={18} />
        <div className="min-w-0">
          <span className="block truncate text-aro-sm text-aro-ink">{project.default_workdir || p.noFolder}</span>
          {project.default_workdir ? <span className="block text-aro-xs text-aro-ink-3">{p.folder}</span> : null}
        </div>
      </section>
    </div>
  )
}
