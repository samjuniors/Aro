import { afterEach, expect, it } from 'vitest'

import { $activeSessionId, $selectedStoredSessionId } from '@/store/session'
import { $sessionStates } from '@/store/session-states'

import { $workspaceOpenTabs } from './store'
import { watchTaskTabs } from './task-tabs'

const state = (storedSessionId: string, toolName: string) =>
  ({ messages: [{ id: 'm', parts: [{ toolName, type: 'tool-call' }], role: 'assistant' }], storedSessionId }) as never

let stop = () => {}
afterEach(() => {
  stop()
  $sessionStates.set({})
  $activeSessionId.set(null)
  $selectedStoredSessionId.set(null)
})

it('opens Changes when this task edits a file, not for a command or for the chat being left', () => {
  stop = watchTaskTabs()
  $sessionStates.set({ r1: state('one', 'patch'), r2: state('two', 'terminal') })
  $activeSessionId.set('r1')
  // The runtime still points at chat one while chat two is already selected.
  $selectedStoredSessionId.set('two')
  expect($workspaceOpenTabs.get()).toEqual([])

  $activeSessionId.set('r2')
  expect($workspaceOpenTabs.get()).toEqual([])

  $sessionStates.set({ ...$sessionStates.get(), r2: state('two', 'write_file') })
  expect($workspaceOpenTabs.get()).toEqual(['changes'])
})
