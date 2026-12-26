import { useStore } from '@nanostores/react'
import type { ReadableAtom } from 'nanostores'
import { useEffect } from 'react'

import { type ChatMessage, chatMessageText } from '@/lib/chat-messages'
import { $nextSteps, clearNextStep, requestNextStep } from '@/store/next-step'
import { $prChecksByCwd, checksState, describePrChecks } from '@/store/pr-checks'
import { $todosBySession } from '@/store/todos'

// Last busy state seen per session, so a turn ending is seen once even across remounts.
const busyBySession = new Map<string, boolean>()
// Same for the pull request's checks, so opening a task whose checks ended long ago asks nothing.
const ciBySession = new Map<string, string>()

const askNextStep = (sessionId: string, messages: ChatMessage[], cwd: string) => {
  const asked = messages.findLastIndex(message => message.role === 'user')
  const user = asked < 0 ? '' : chatMessageText(messages[asked]).trim()

  // Everything said since: a turn that used tools can end on an empty bubble.
  const agent = messages
    .slice(asked + 1)
    .filter(message => message.role === 'assistant')
    .map(message => chatMessageText(message).trim())
    .filter(Boolean)
    .join('\n\n')

  if (!user || !agent) {
    return
  }

  const open = ($todosBySession.get()[sessionId] ?? [])
    .filter(todo => todo.status === 'pending' || todo.status === 'in_progress')
    .slice(0, 5)
    .map(todo => `Plan step not done: ${todo.content.slice(0, 200)}`)

  void requestNextStep(
    sessionId,
    user,
    agent,
    [describePrChecks($prChecksByCwd.get()[cwd]), ...open].filter(Boolean).join('\n')
  )
}

/** The ghost suggestion for this session: asked for when a turn ends and when the pull request's checks finish,
 *  dropped when the next turn starts. */
export function useNextStep(
  sessionId: null | string,
  busy: boolean,
  $messages: ReadableAtom<ChatMessage[]>,
  cwd = ''
): string {
  const steps = useStore($nextSteps)
  const ci = checksState(useStore($prChecksByCwd)[cwd]?.checks ?? [])

  useEffect(() => {
    if (!sessionId) {
      return
    }

    const wasBusy = busyBySession.get(sessionId) ?? false
    busyBySession.set(sessionId, busy)

    if (busy) {
      clearNextStep(sessionId)
    } else if (wasBusy) {
      askNextStep(sessionId, $messages.get(), cwd)
    }
  }, [busy, cwd, sessionId, $messages])

  useEffect(() => {
    if (!sessionId) {
      return
    }

    const finished = ciBySession.get(sessionId) === 'pending' && (ci === 'fail' || ci === 'pass')
    ciBySession.set(sessionId, ci)

    if (finished && !busy) {
      askNextStep(sessionId, $messages.get(), cwd)
    }
  }, [busy, ci, cwd, sessionId, $messages])

  return sessionId ? (steps[sessionId] ?? '') : ''
}
