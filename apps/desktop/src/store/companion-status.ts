import type { PetActivity, PetState } from '@/store/pet'

export type CompanionVisualState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'completed' | 'error'

export interface CompanionStatus {
  label: 'Idle' | 'Listening' | 'Thinking' | 'Speaking' | 'Needs input' | 'Blocked' | 'Ready' | 'Running'
  visual: CompanionVisualState
  /** Undefined means the existing pet agent activity drives its animation. */
  petOverride?: PetState
  hint: string
}

/**
 * Unifies presentation of REAL voice and agent activity; never starts audio,
 * changes agent permissions, or synthesizes a task status. Active microphone
 * capture takes precedence so users can always tell when OLYQA is listening.
 */
export function resolveCompanionStatus({
  voiceStatus,
  conversationStatus,
  activity,
  busy
}: {
  voiceStatus: string
  conversationStatus: string
  activity: PetActivity
  busy: boolean
}): CompanionStatus {
  if (voiceStatus === 'recording' || conversationStatus === 'listening') {
    return {
      label: 'Listening',
      visual: 'listening',
      petOverride: 'waiting',
      hint: 'Microphone active — OLYQA is listening'
    }
  }

  if (conversationStatus === 'speaking') {
    return { label: 'Speaking', visual: 'speaking', petOverride: 'wave', hint: 'Reading the reply aloud' }
  }

  if (voiceStatus === 'transcribing' || conversationStatus === 'thinking') {
    return { label: 'Thinking', visual: 'thinking', petOverride: 'review', hint: 'Processing your voice request' }
  }

  if (activity.awaitingInput) {
    return {
      label: 'Needs input',
      visual: 'thinking',
      petOverride: 'waiting',
      hint: 'An agent needs your approval or answer'
    }
  }

  if (activity.error) {
    return { label: 'Blocked', visual: 'error', petOverride: 'failed', hint: 'An agent encountered a problem' }
  }

  if (activity.celebrate || activity.justCompleted) {
    return { label: 'Ready', visual: 'completed', petOverride: 'wave', hint: 'The latest task completed' }
  }

  if (activity.toolRunning || activity.reasoning || activity.busy || busy) {
    return { label: 'Running', visual: 'thinking', petOverride: 'run', hint: 'The agent is working' }
  }

  return { label: 'Idle', visual: 'idle', hint: 'Open OLYQA Companion to chat or talk' }
}
