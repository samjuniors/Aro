import { describe, expect, it } from 'vitest'

import { attentionCount, filterThreadGroups, groupThreads, threadGroupFor } from './threads'

describe('autopilot threads', () => {
  it('maps kanban statuses to thread groups', () => {
    expect(threadGroupFor('review')).toBe('review')
    expect(threadGroupFor('blocked')).toBe('waiting')
    expect(['triage', 'todo', 'ready', 'running', 'something-new'].map(threadGroupFor)).toEqual(
      Array(5).fill('working')
    )
    expect(threadGroupFor('done')).toBe('resolved')
    expect(threadGroupFor('archived')).toBe('resolved')
  })

  it('groups a board in attention order, newest first, dropping empty groups', () => {
    const groups = groupThreads({
      columns: [
        { name: 'running', tasks: [{ id: 'a', title: 'A', status: 'running', created_at: 1 }] },
        { name: 'done', tasks: [{ id: 'b', title: 'B', status: 'done' }] },
        {
          name: 'blocked',
          tasks: [
            { id: 'c', title: 'C', status: 'blocked', created_at: 1 },
            { id: 'd', title: 'D', status: 'blocked', created_at: 5 }
          ]
        }
      ]
    })

    expect(groups.map(g => g.id)).toEqual(['waiting', 'working', 'resolved'])
    expect(groups[0].threads.map(t => t.id)).toEqual(['d', 'c'])
    expect(attentionCount(groups)).toBe(2)
  })

  it('handles a missing board', () => {
    expect(groupThreads(undefined)).toEqual([])
  })

  it('filters threads by title or summary and drops empty groups', () => {
    const groups = groupThreads({
      columns: [
        {
          name: 'running',
          tasks: [
            { id: 'a', title: 'Add login', status: 'running' },
            { id: 'b', title: 'Fix CSS', status: 'running', latest_summary: 'login button color' }
          ]
        },
        { name: 'done', tasks: [{ id: 'c', title: 'Docs', status: 'done' }] }
      ]
    })

    expect(filterThreadGroups(groups, '  ')).toBe(groups)
    expect(filterThreadGroups(groups, 'LOGIN')).toEqual([
      { id: 'working', threads: [groups[0].threads[0], groups[0].threads[1]] }
    ])
    expect(filterThreadGroups(groups, 'zzz')).toEqual([])
  })
})
