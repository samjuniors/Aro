import { describe, expect, it } from 'vitest'

import { agentPhase, contentPhase, taskTone, taskToneIsLive } from './agent-status'

describe('taskTone', () => {
  it('puts a blocking question above everything else', () => {
    expect(taskTone({ dot: 'needs-input', pr: 'merged', failed: true })).toBe('needs')
  })

  it('shows a live turn over a PR and an error marker', () => {
    expect(taskTone({ dot: 'working', pr: 'open', failed: true })).toBe('running')
    expect(taskTone({ dot: 'stalled', pr: 'open' })).toBe('quiet')
  })

  it('shows failure over an unread finish', () => {
    expect(taskTone({ dot: 'unread', failed: true })).toBe('failed')
  })

  it('shows an unread finish as review, above the PR', () => {
    expect(taskTone({ dot: 'unread', pr: 'merged' })).toBe('review')
  })

  it('keeps background work visible over the PR', () => {
    expect(taskTone({ dot: 'background', pr: 'open' })).toBe('background')
  })

  it('falls back to the PR state for a settled task', () => {
    expect(taskTone({ dot: 'idle', pr: 'merged' })).toBe('pr-merged')
    expect(taskTone({ dot: 'idle', pr: 'open' })).toBe('pr-open')
    expect(taskTone({ dot: 'draft', pr: 'draft' })).toBe('pr-draft')
    expect(taskTone({ pr: 'closed' })).toBe('pr-closed')
  })

  it('is idle with nothing to say', () => {
    expect(taskTone({})).toBe('idle')
    expect(taskTone({ dot: 'draft', pr: 'none' })).toBe('idle')
  })

  it('animates only live tones', () => {
    expect(taskToneIsLive('running')).toBe(true)
    expect(taskToneIsLive('needs')).toBe(true)
    expect(taskToneIsLive('background')).toBe(true)
    expect(taskToneIsLive('quiet')).toBe(false)
    expect(taskToneIsLive('pr-merged')).toBe(false)
  })
})

describe('contentPhase and agentPhase', () => {
  const text = (status?: string) => ({ type: 'text', ...(status ? { status: { type: status } } : {}) })
  const tool = (settled: boolean) => ({ type: 'tool-call', ...(settled ? { result: 'ok' } : {}) })

  it('is thinking before anything arrives', () => {
    expect(contentPhase([], true)).toBe('thinking')
  })

  it('is thinking while reasoning streams', () => {
    expect(contentPhase([{ type: 'reasoning' }], true)).toBe('thinking')
  })

  it('is writing while prose streams', () => {
    expect(contentPhase([{ type: 'reasoning' }, text('running')], true)).toBe('writing')
    expect(contentPhase([text()], true)).toBe('writing')
  })

  it('is thinking in the gap after a settled bubble', () => {
    expect(contentPhase([text()], false)).toBe('thinking')
    expect(contentPhase([text('complete')], true)).toBe('thinking')
  })

  it('is running while a tool call is in flight', () => {
    expect(contentPhase([text(), tool(false)], true)).toBe('running')
  })

  it('is thinking once the tail tool has settled', () => {
    expect(contentPhase([tool(true)], true)).toBe('thinking')
    expect(contentPhase([{ type: 'tool-call', completedAt: 1 }], true)).toBe('thinking')
  })

  it('runs while a tool call is drafted or the thread is compacting', () => {
    expect(agentPhase('writing', { drafting: true })).toBe('running')
    expect(agentPhase('thinking', { compacting: true })).toBe('running')
  })

  it('waits when the provider names a wait, whatever else is going on', () => {
    expect(agentPhase('running', { drafting: true, providerWait: 'Rate limited, retrying' })).toBe('waiting')
  })

  it('keeps the parts phase with no named wait', () => {
    expect(agentPhase('writing')).toBe('writing')
    expect(agentPhase('thinking', { providerWait: '' })).toBe('thinking')
  })
})
