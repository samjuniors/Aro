/**
 * AGENT STATUS — the two state vocabularies OLYQA paints with motion:
 *
 * 1. `TaskTone`: what a task (session) row's dot says in lists and sidebars.
 *    Folded from signals the app already holds (the resolved session dot
 *    state, the branch's pull request, the session error marker), loudest
 *    first, so a row can only ever claim one state.
 * 2. `AgentPhase`: what the chat's activity glyph says while a turn runs.
 *    Read off the tail message's parts and the named waits.
 *
 * Pure on purpose: Bot Mode's job cards (Working / Needs input / Done) reuse
 * these tones rather than inventing a second set.
 */

import type { PullRequestBucket } from '@/store/pull-requests'
import type { SessionDotState } from '@/store/session-dot-state'

export type TaskTone =
  | 'background'
  | 'failed'
  | 'idle'
  | 'needs'
  | 'pr-closed'
  | 'pr-draft'
  | 'pr-merged'
  | 'pr-open'
  | 'quiet'
  | 'review'
  | 'running'

export interface TaskToneInput {
  /** The resolved `$sessionDotStateById` entry for the row. */
  dot?: SessionDotState
  /** `pullRequestBucket(pr)` for the row's branch. */
  pr?: PullRequestBucket
  /** The session carries the backend's error marker. */
  failed?: boolean
}

/** Priority, loudest first: what needs the user, then what is live, then what
 *  ended badly, then what finished unseen, then where the branch's PR stands. */
export function taskTone({ dot = 'idle', pr = 'none', failed = false }: TaskToneInput): TaskTone {
  if (dot === 'needs-input') {
    return 'needs'
  }

  if (dot === 'working') {
    return 'running'
  }

  // Still authoritatively running, nothing has arrived for a while.
  if (dot === 'stalled') {
    return 'quiet'
  }

  if (failed) {
    return 'failed'
  }

  if (dot === 'unread') {
    return 'review'
  }

  // A background process or delegated child outlived the turn.
  if (dot === 'background') {
    return 'background'
  }

  if (pr === 'merged') {
    return 'pr-merged'
  }

  if (pr === 'open') {
    return 'pr-open'
  }

  if (pr === 'draft') {
    return 'pr-draft'
  }

  if (pr === 'closed') {
    return 'pr-closed'
  }

  return 'idle'
}

/** Tones whose dot animates: the only states where something is happening. */
export const taskToneIsLive = (tone: TaskTone): boolean =>
  tone === 'running' || tone === 'needs' || tone === 'background'

export type AgentPhase = 'running' | 'thinking' | 'waiting' | 'writing'

export interface AgentPhasePart {
  completedAt?: number
  result?: unknown
  status?: { type?: string }
  type: string
}

export interface AgentPhaseWaits {
  /** Auto-compaction is summarizing the thread. */
  compacting?: boolean
  /** The model is drafting a tool call's arguments. */
  drafting?: boolean
  /** The provider asked us to wait (rate limit, model load, queue). */
  providerWait?: string
}

const unsettledTool = (part: AgentPhasePart): boolean =>
  part.type === 'tool-call' && part.result === undefined && part.completedAt === undefined

/**
 * The phase the tail message's parts show: a tool in flight is running,
 * prose arriving is writing, and reasoning or nothing yet is thinking. A
 * settled tail (a sealed bubble, a finished tool) while the turn goes on
 * means the agent is deciding its next step, which is thinking too.
 *
 * Takes only the message, so it can run inside a store selector.
 */
export function contentPhase(content: readonly AgentPhasePart[], streaming: boolean): AgentPhase {
  if (content.some(unsettledTool)) {
    return 'running'
  }

  const tail = content.at(-1)

  return streaming && tail?.type === 'text' && tail.status?.type !== 'complete' ? 'writing' : 'thinking'
}

/** Named waits win over what the parts show: they say exactly what the agent
 *  is blocked on. */
export function agentPhase(base: AgentPhase, waits: AgentPhaseWaits = {}): AgentPhase {
  if (waits.providerWait) {
    return 'waiting'
  }

  return waits.drafting || waits.compacting ? 'running' : base
}
