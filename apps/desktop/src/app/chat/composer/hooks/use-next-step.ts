import { useStore } from '@nanostores/react'
import type { ReadableAtom } from 'nanostores'
import { useEffect } from 'react'

import { type ChatMessage, chatMessageText } from '@/lib/chat-messages'
import { $nextSteps, clearNextStep, requestNextStep } from '@/store/next-step'

const lastText = (messages: ChatMessage[], role: ChatMessage['role']) =>
  chatMessageText(messages.findLast(m => m.role === role) ?? { id: '', parts: [], role }).trim()

// Last busy state seen per session, so a turn ending is seen once even across remounts.
const busyBySession = new Map<string, boolean>()

/** The ghost suggestion for this session: asked for when a turn ends, dropped
 *  when the next one starts. */
export function useNextStep(sessionId: null | string, busy: boolean, $messages: ReadableAtom<ChatMessage[]>): string {
  const steps = useStore($nextSteps)

  useEffect(() => {
    if (!sessionId) {
      return
    }

    const wasBusy = busyBySession.get(sessionId) ?? false
    busyBySession.set(sessionId, busy)

    if (busy) {
      clearNextStep(sessionId)
    } else if (wasBusy) {
      const messages = $messages.get()
      const user = lastText(messages, 'user')
      const agent = lastText(messages, 'assistant')

      if (user && agent) {
        void requestNextStep(sessionId, user, agent)
      }
    }
  }, [busy, sessionId, $messages])

  return sessionId ? (steps[sessionId] ?? '') : ''
}
