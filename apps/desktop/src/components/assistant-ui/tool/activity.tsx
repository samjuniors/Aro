import type { FC } from 'react'

import {
  IconCode,
  IconEye,
  IconGlobe,
  IconLayers,
  IconMcp,
  IconSearch,
  IconTerminal
} from '@/aro/Icons'
import type { ChatMessage } from '@/lib/chat-messages'
import { isSilentTool } from '@/lib/tool-render-class'

import { type RunCategory, toolCategory } from './run-summary'

export type ActivityKind = 'code' | 'delegate' | 'files' | 'image' | 'run' | 'tool' | 'web'

/** What a working turn is doing right now, for the line above the composer. */
export type WorkMode = 'thinking' | 'writing' | ActivityKind

const KIND: Record<RunCategory, ActivityKind> = {
  analyze: 'image',
  browse: 'web',
  delegate: 'delegate',
  edit: 'code',
  explore: 'files',
  interact: 'web',
  other: 'tool',
  read: 'web',
  run: 'run',
  search: 'web'
}

const KIND_ICON: Record<ActivityKind, FC<{ className?: string; size?: number }>> = {
  code: IconCode,
  delegate: IconLayers,
  files: IconSearch,
  image: IconEye,
  run: IconTerminal,
  tool: IconMcp,
  web: IconGlobe
}

export const activityKind = (toolName: string): ActivityKind =>
  toolName === 'session_search_recall' ? 'files' : KIND[toolCategory(toolName)]

/** The glyph a step line starts with: globe for the web, terminal for a command. */
export const activityIcon = (toolName: string) => KIND_ICON[activityKind(toolName)]

/** The newest call still going wins, then what the last part is; every gap in between is the model thinking. */
export function workMode(messages: readonly ChatMessage[]): WorkMode {
  const last = messages.at(-1)

  if (last?.role !== 'assistant') {
    return 'thinking'
  }

  const call = last.parts.findLast(
    part =>
      part.type === 'tool-call' &&
      part.result === undefined &&
      part.completedAt === undefined &&
      !isSilentTool(part.toolName)
  )

  if (call?.type === 'tool-call') {
    return activityKind(call.toolName)
  }

  const tail = last.parts.at(-1)

  return tail?.type === 'text' && tail.text.trim() ? 'writing' : 'thinking'
}
