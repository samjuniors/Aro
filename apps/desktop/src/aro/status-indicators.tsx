import './status-indicators.css'

import { cn } from '@/lib/utils'

import type { AgentPhase, TaskTone } from './agent-status'

export interface TaskStatusDotProps {
  className?: string
  /** Spoken and shown on hover, so the state never rests on colour alone. */
  label?: string
  tone: TaskTone
}

/** A task's status as one dot: the sidebar row today, Bot Mode job cards later. */
export function TaskStatusDot({ className, label, tone }: TaskStatusDotProps) {
  return (
    <i
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn('aro-status-dot', className)}
      data-tone={tone}
      role={label ? 'img' : undefined}
      title={label}
    />
  )
}

export interface AgentPhaseGlyphProps {
  className?: string
  phase: AgentPhase
}

/** Three dots on a triangle whose motion names what the agent is doing.
 *  Decorative: the row it sits in carries the words. */
export function AgentPhaseGlyph({ className, phase }: AgentPhaseGlyphProps) {
  return (
    <span aria-hidden="true" className={cn('aro-phase-glyph', className)} data-phase={phase} data-slot="aro-phase-glyph">
      <i />
      <i />
      <i />
    </span>
  )
}
