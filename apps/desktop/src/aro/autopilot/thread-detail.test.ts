import { describe, expect, it } from 'vitest'

import { activeRunId, activity, latestSteps, prLinks, type ThreadDetail } from './thread-detail'

const detail = (over: Partial<ThreadDetail> = {}): ThreadDetail => ({
  task: { id: 't1', title: 'T', status: 'running' },
  comments: [],
  events: [],
  runs: [],
  ...over
})

describe('thread detail', () => {
  it('reads the newest reported checklist and skips bad rows', () => {
    const events = [
      { id: 1, kind: 'heartbeat', created_at: 1, payload: { steps: [{ text: 'old', status: 'done' }] } },
      {
        id: 2,
        kind: 'heartbeat',
        created_at: 2,
        payload: { steps: [{ text: 'Read code', status: 'done' }, { text: 'Fix', status: 'weird' }, { text: ' ' }] }
      },
      { id: 3, kind: 'heartbeat', created_at: 3, payload: { note: 'no steps here' } }
    ]

    expect(latestSteps(events)).toEqual([
      { text: 'Read code', state: 'done' },
      { text: 'Fix', state: 'todo' }
    ])
    expect(latestSteps([])).toEqual([])
  })

  it('finds pull request links once each', () => {
    const url = 'https://github.com/acme/app/pull/12'

    expect(
      prLinks(
        detail({
          task: { id: 't', title: 'T', status: 'review', result: `Opened ${url}` },
          comments: [{ id: 1, author: 'w', body: `see ${url} and https://github.com/acme/app/issues/3`, created_at: 1 }]
        })
      )
    ).toEqual([url])
  })

  it('merges comments with notable events in time order', () => {
    const items = activity(
      detail({
        comments: [{ id: 1, author: 'you', body: 'Use JSON', created_at: 5 }],
        events: [
          { id: 1, kind: 'spawned', created_at: 1, payload: null },
          { id: 2, kind: 'heartbeat', created_at: 2, payload: null },
          { id: 3, kind: 'blocked', created_at: 3, payload: { reason: 'Keep export?' } },
          { id: 4, kind: 'edited', created_at: 4, payload: null }
        ]
      })
    )

    expect(items.map(i => [i.kind, i.text])).toEqual([
      ['started', undefined],
      ['blocked', 'Keep export?'],
      ['comment', 'Use JSON']
    ])
  })

  it('finds the live run', () => {
    expect(
      activeRunId(
        detail({
          runs: [
            { id: 1, status: 'done', ended_at: 2 },
            { id: 2, status: 'running' }
          ]
        })
      )
    ).toBe(2)
    expect(activeRunId(detail())).toBeNull()
  })
})
