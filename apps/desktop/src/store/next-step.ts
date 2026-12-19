import { map } from 'nanostores'

import { requestOneShot } from '@/lib/oneshot'

/** One suggested next message per session, shown as the composer's ghost text
 *  after a turn finishes. Tab takes it. */
export const $nextSteps = map<Record<string, string>>({})

// Per session: a new turn (clearNextStep) or a newer request drops answers still in flight.
const generations = new Map<string, number>()

const bump = (sessionId: string) => {
  const next = (generations.get(sessionId) ?? 0) + 1
  generations.set(sessionId, next)

  return next
}

export const clearNextStep = (sessionId: string) => {
  bump(sessionId)

  if ($nextSteps.get()[sessionId]) {
    $nextSteps.setKey(sessionId, '')
  }
}

const INSTRUCTIONS =
  'You suggest the next message a developer would most likely send to their coding agent, given the last ' +
  'exchange. Write it as the user, imperative, under 12 words, no quotes. If nothing useful comes next, reply NONE.'

/** First line, no wrapping quotes or bullets, at most 90 characters; '' for NONE. */
export function cleanSuggestion(raw: string): string {
  const line = (raw.split('\n').find(l => l.trim()) ?? '').trim()
  const text = line.replace(/^[-*•\d.)\s]+/, '').replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, '').trim()

  if (!text || /^none\.?$/i.test(text) || text.length > 90) {
    return ''
  }

  return text
}

/** Asks the auxiliary model for a next step. Failures leave no suggestion. */
export async function requestNextStep(sessionId: string, lastUser: string, lastAssistant: string): Promise<void> {
  const mine = bump(sessionId)

  try {
    const text = await requestOneShot({
      input: `User: ${lastUser.slice(-1500)}\n\nAgent: ${lastAssistant.slice(-2500)}`,
      instructions: INSTRUCTIONS,
      maxTokens: 40,
      // The cheap auxiliary backend, not the session's own model.
      sessionId: null,
      task: 'title_generation',
      temperature: 0.2
    })

    if (mine === generations.get(sessionId)) {
      $nextSteps.setKey(sessionId, cleanSuggestion(text))
    }
  } catch {
    // No suggestion is the right fallback for an offline gateway or a model error.
  }
}
