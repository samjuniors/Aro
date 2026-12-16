import { describe, expect, it } from 'vitest'

import { threadFromCreateCall } from './thread-link'

describe('threadFromCreateCall', () => {
  it('reads the new thread from a JSON string or object result', () => {
    expect(threadFromCreateCall({ title: ' Fix upload ' }, '{"ok": true, "task_id": "t_1"}')).toEqual({
      id: 't_1',
      title: 'Fix upload'
    })
    expect(threadFromCreateCall({}, { ok: true, task_id: 't_2' })).toEqual({ id: 't_2', title: 't_2' })
  })

  it('returns null for pending, failed or unreadable results', () => {
    expect(threadFromCreateCall({ title: 'x' }, undefined)).toBeNull()
    expect(threadFromCreateCall({ title: 'x' }, '{"ok": false, "error": "nope"}')).toBeNull()
    expect(threadFromCreateCall({ title: 'x' }, 'not json')).toBeNull()
  })
})
