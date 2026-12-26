import { computed } from 'nanostores'

import { mapToolName } from '@/aro/live'
import type { ChatMessage } from '@/lib/chat-messages'
import { $activeSessionId, $selectedStoredSessionId } from '@/store/session'
import { $sessionStates } from '@/store/session-states'
import { $subagentsBySession } from '@/store/subagents'
import { $todosBySession } from '@/store/todos'

import { offerWorkspaceTab, workspaceTabOffered } from './store'

const editedFiles = (messages: readonly ChatMessage[]) =>
  messages.some(message =>
    message.parts.some(part => part.type === 'tool-call' && ['edit', 'write'].includes(mapToolName(part.toolName)))
  )

const $task = computed(
  [$activeSessionId, $selectedStoredSessionId, $sessionStates, $todosBySession, $subagentsBySession],
  (runtimeId, storedId, states, todos, subagents) => ({
    runtimeId,
    state: runtimeId ? states[runtimeId] : undefined,
    storedId,
    subagents,
    todos
  })
)

/** Open the side panel's tabs as the task on screen needs them: a plan, subagents, edited files. */
export const watchTaskTabs = () =>
  $task.subscribe(({ runtimeId, state, storedId, subagents, todos }) => {
    // While chats switch, the runtime can still be the last chat's: its work must not open tabs in this one.
    if (!runtimeId || !storedId || state?.storedSessionId !== storedId) {
      return
    }

    if (todos[runtimeId]?.length) {
      offerWorkspaceTab('plan')
    }

    if (subagents[runtimeId]?.length) {
      offerWorkspaceTab('fleet')
    }

    // Checked first because this runs on every streamed token.
    if (!workspaceTabOffered('changes') && editedFiles(state.messages)) {
      offerWorkspaceTab('changes')
    }
  })
