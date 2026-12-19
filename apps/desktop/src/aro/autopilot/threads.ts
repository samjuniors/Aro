/** Autopilot threads are Kanban tasks: the lead chat files them with the
 *  kanban tools, the gateway dispatcher runs each in its own worktree. This
 *  module only sorts a board into the four groups the Threads pane shows. */

export interface ThreadTask {
  id: string
  title: string
  status: string
  assignee?: null | string
  latest_summary?: null | string
  progress?: null | { done: number; total: number }
  created_at?: number
}

export interface ThreadBoard {
  columns: { name: string; tasks: ThreadTask[] }[]
}

export type ThreadGroupId = 'review' | 'waiting' | 'working' | 'resolved'

/** Display order: what needs the person first. */
export const THREAD_GROUP_ORDER: readonly ThreadGroupId[] = ['review', 'waiting', 'working', 'resolved']

export function threadGroupFor(status: string): ThreadGroupId {
  switch (status) {
    case 'review':
      return 'review'

    case 'blocked':
      return 'waiting'

    case 'done':

    case 'archived':
      return 'resolved'

    default:
      // triage, todo, ready, running and any status a newer backend adds.
      return 'working'
  }
}

export interface ThreadGroup {
  id: ThreadGroupId
  threads: ThreadTask[]
}

/** Groups in display order, empty groups dropped, newest thread first. */
export function groupThreads(board: null | ThreadBoard | undefined): ThreadGroup[] {
  const byGroup = new Map<ThreadGroupId, ThreadTask[]>()

  for (const column of board?.columns ?? []) {
    for (const task of column.tasks ?? []) {
      const id = threadGroupFor(task.status || column.name)
      byGroup.set(id, [...(byGroup.get(id) ?? []), task])
    }
  }

  return THREAD_GROUP_ORDER.filter(id => byGroup.has(id)).map(id => ({
    id,
    threads: byGroup.get(id)!.sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
  }))
}

/** Count of threads that need the person: ready for review or waiting. */
export function attentionCount(groups: ThreadGroup[]): number {
  return groups.filter(g => g.id === 'review' || g.id === 'waiting').reduce((n, g) => n + g.threads.length, 0)
}

/** Groups whose threads match the search (title or latest summary), empty groups dropped. */
export function filterThreadGroups(groups: ThreadGroup[], query: string): ThreadGroup[] {
  const q = query.trim().toLowerCase()

  if (!q) {
    return groups
  }

  return groups
    .map(group => ({
      ...group,
      threads: group.threads.filter(t => `${t.title} ${t.latest_summary ?? ''}`.toLowerCase().includes(q))
    }))
    .filter(group => group.threads.length > 0)
}
