import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { $activeSessionId, $selectedStoredSessionId } from '@/store/session'
import { $subagentsBySession } from '@/store/subagents'

import { FleetSection } from './fleet-section'

describe('FleetSection', () => {
  const sessionId = 'test-session-fleet'

  beforeEach(() => {
    $activeSessionId.set(sessionId)
    $selectedStoredSessionId.set(sessionId)
    $subagentsBySession.set({})
  })

  afterEach(() => {
    cleanup()
    $activeSessionId.set(null)
    $selectedStoredSessionId.set(null)
    $subagentsBySession.set({})
  })

  it('renders clean empty state when no subagents exist for session', () => {
    render(<FleetSection />)

    expect(screen.getByText('No subagents in this session')).toBeDefined()
    expect(
      screen.getByText(/When the agent delegates work to subagents or background workers/i)
    ).toBeDefined()
  })

  it('renders active and completed subagents with stats and filtering', () => {
    $subagentsBySession.set({
      [sessionId]: [
        {
          id: 'sub-1',
          parentId: null,
          goal: 'Research database schema',
          status: 'running',
          model: 'claude-3-5-sonnet',
          taskCount: 3,
          taskIndex: 1,
          startedAt: Date.now() - 5000,
          updatedAt: Date.now(),
          durationSeconds: 5,
          currentTool: 'read_file',
          filesRead: ['schema.sql'],
          filesWritten: [],
          stream: [{ at: Date.now(), kind: 'tool', text: 'Reading schema.sql' }]
        },
        {
          id: 'sub-2',
          parentId: null,
          goal: 'Generate migration scripts',
          status: 'completed',
          model: 'claude-3-5-sonnet',
          taskCount: 2,
          taskIndex: 2,
          startedAt: Date.now() - 20000,
          updatedAt: Date.now(),
          durationSeconds: 15,
          summary: 'Successfully created migration files',
          filesRead: [],
          filesWritten: ['migrations/001_init.sql'],
          stream: []
        }
      ]
    })

    render(<FleetSection />)

    // Header metrics
    expect(screen.getByText('1 running')).toBeDefined()
    expect(screen.getByText('2 total')).toBeDefined()

    // Subagent cards
    expect(screen.getByText('Research database schema')).toBeDefined()
    expect(screen.getByText('Generate migration scripts')).toBeDefined()

    // Filter by Running
    fireEvent.click(screen.getByRole('button', { name: /Running \(1\)/i }))
    expect(screen.getByText('Research database schema')).toBeDefined()
    expect(screen.queryByText('Generate migration scripts')).toBeNull()

    // Filter by Done
    fireEvent.click(screen.getByRole('button', { name: /Done \(1\)/i }))
    expect(screen.queryByText('Research database schema')).toBeNull()
    expect(screen.getByText('Generate migration scripts')).toBeDefined()

    // Expand details
    fireEvent.click(screen.getByText('Generate migration scripts'))
    expect(screen.getByText('Successfully created migration files')).toBeDefined()
    expect(screen.getByText('+ migrations/001_init.sql')).toBeDefined()
  })
})
