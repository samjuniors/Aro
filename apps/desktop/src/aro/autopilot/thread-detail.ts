/** Pure helpers for one Autopilot thread (a Kanban task detail). */

export interface ThreadComment {
  id: number | string
  author: string
  body: string
  created_at: number
}

export interface ThreadEvent {
  id: number
  kind: string
  payload: unknown
  created_at: number
}

export interface ThreadRun {
  id: number | string
  status: string
  summary?: null | string
  ended_at?: null | number
}

export interface ThreadDetail {
  task: {
    id: string
    title: string
    status: string
    body?: null | string
    result?: null | string
    latest_summary?: null | string
    branch_name?: null | string
  }
  comments: ThreadComment[]
  events: ThreadEvent[]
  attachments?: { id: number | string; filename: string }[] | null
  runs: ThreadRun[]
}

export type StepState = 'done' | 'doing' | 'todo' | 'blocked'

export interface ThreadStep {
  text: string
  state: StepState
}

const STEP_STATES = new Set<StepState>(['done', 'doing', 'todo', 'blocked'])

/** The worker's checklist: the newest event whose payload carries `steps`
 *  ({text, status}[]). Workers report it with each heartbeat. */
export function latestSteps(events: ThreadEvent[]): ThreadStep[] {
  for (const event of [...events].sort((a, b) => b.id - a.id)) {
    const steps = (event.payload as { steps?: unknown } | null)?.steps

    if (Array.isArray(steps)) {
      return steps.flatMap(step => {
        const text = typeof step?.text === 'string' ? step.text.trim() : ''
        const state = STEP_STATES.has(step?.status) ? (step.status as StepState) : 'todo'

        return text ? [{ text, state }] : []
      })
    }
  }

  return []
}

const PR_URL = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g

/** Pull request links the thread mentioned anywhere, first mention first. */
export function prLinks(detail: ThreadDetail): string[] {
  const texts = [
    detail.task.result,
    detail.task.latest_summary,
    ...detail.comments.map(c => c.body),
    ...detail.runs.map(r => r.summary)
  ]

  return [...new Set(texts.flatMap(text => (text ?? '').match(PR_URL) ?? []))]
}

export type ActivityKind =
  'comment' | 'started' | 'note' | 'blocked' | 'unblocked' | 'review' | 'done' | 'stopped' | 'failed'

export interface ActivityItem {
  key: string
  kind: ActivityKind
  at: number
  author?: string
  text?: string
}

const EVENT_KIND: Record<string, ActivityKind> = {
  spawned: 'started',
  heartbeat: 'note',
  blocked: 'blocked',
  unblocked: 'unblocked',
  review_requested: 'review',
  completed: 'done',
  reclaimed: 'stopped',
  gave_up: 'failed',
  timed_out: 'failed'
}

function payloadText(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') {
    return undefined
  }

  const p = payload as Record<string, unknown>
  const text = [p.note, p.reason, p.summary, p.error].find(v => typeof v === 'string' && v.trim())

  return text as string | undefined
}

/** Comments and the events a person cares about, oldest first. Heartbeats
 *  only appear when they carry a note. */
export function activity(detail: ThreadDetail): ActivityItem[] {
  const items: ActivityItem[] = detail.comments.map(c => ({
    key: `c${c.id}`,
    kind: 'comment',
    at: c.created_at,
    author: c.author,
    text: c.body
  }))

  for (const event of detail.events) {
    const kind = EVENT_KIND[event.kind]
    const text = payloadText(event.payload)

    if (!kind || (kind === 'note' && !text)) {
      continue
    }

    items.push({ key: `e${event.id}`, kind, at: event.created_at, text })
  }

  return items.sort((a, b) => a.at - b.at)
}

/** The run a Stop button would end, if one is in flight. */
export function activeRunId(detail: ThreadDetail): null | number | string {
  return detail.runs.find(run => run.ended_at == null && run.status === 'running')?.id ?? null
}
