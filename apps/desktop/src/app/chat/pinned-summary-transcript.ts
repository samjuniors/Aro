import { collectArtifactsForSession } from '@/app/artifacts/artifact-utils'
import type { ChatMessage, ChatMessagePart } from '@/lib/chat-messages'
import { mediaPathFromMarkdownHref } from '@/lib/media'
import { isFileEditTool } from '@/lib/tool-render-class'
import type { SessionInfo, SessionMessage } from '@/types/hermes'

export interface TranscriptPullRequest {
  number: number
  repo: string
  url: string
}

export interface SideQuestion {
  answer: string
  id: string
  question: string
}

export interface TranscriptItems {
  documents: string[]
  images: string[]
  links: string[]
  pullRequests: TranscriptPullRequest[]
  sideQuestions: SideQuestion[]
}

interface PartItems {
  files: string[]
  links: string[]
}

const DOCUMENT_RE = /\.(?:csv|docx?|html?|md|pdf|pptx?|txt|xlsx?)$/i
const IMAGE_RE = /\.(?:bmp|gif|jpe?g|png|svg|webp)$/i
const FENCE_RE = /```[\s\S]*?(?:```|$)/g
const MEDIA_HREF_RE = /\]\((#media:[^)\s]+)\)/g
const PULL_REQUEST_RE = /^https:\/\/[^/]+\/([^/]+\/[^/]+)\/pull\/(\d+)(?=[/?#]|$)/
const SIDE_QUESTION_RE = /^\[btw(?: "([\s\S]*?)")?(?: \([^()\s]*\))?\]\n([\s\S]*)$/
// Shells print every path they touch, so their output says nothing about what the task delivered.
const NOISY_TOOLS = new Set(['process', 'terminal'])
const NO_SESSION = { id: '' } as SessionInfo
const NOTHING: PartItems = { files: [], links: [] }

// Parts are replaced, never mutated, so a streamed reply re-reads only the part that grew.
const cache = new WeakMap<ChatMessagePart, PartItems>()

const collect = (message: Partial<SessionMessage>) =>
  collectArtifactsForSession(NO_SESSION, [message as SessionMessage])

function readPart(part: ChatMessagePart): PartItems {
  if (part.type === 'text') {
    const text = part.text.replace(FENCE_RE, '')

    return {
      // Only delivered files count; a path merely mentioned in prose may not exist.
      files: Array.from(text.matchAll(MEDIA_HREF_RE), match => mediaPathFromMarkdownHref(match[1])).filter(
        path => path !== null
      ),
      links: collect({ content: text, role: 'assistant' })
        .map(item => item.value)
        .filter(value => /^https?:/i.test(value))
    }
  }

  if (part.type !== 'tool-call' || part.isError || part.result === undefined || NOISY_TOOLS.has(part.toolName)) {
    return NOTHING
  }

  const files = collect({ content: part.result as SessionMessage['content'], role: 'tool', tool_name: part.toolName })
    .map(item => item.value)
    .filter(value => !/^(?:data|https?):/i.test(value))

  const path = (part.args as undefined | { path?: unknown })?.path
  const failed = Boolean((part.result as null | { error?: unknown })?.error)

  // Older results carry no path of their own, only the call does.
  return !files.length && !failed && isFileEditTool(part.toolName) && typeof path === 'string'
    ? { files: [path], links: [] }
    : { files, links: [] }
}

/** What this chat produced or pointed at, newest first. */
export function transcriptItems(messages: readonly ChatMessage[]): TranscriptItems {
  const files = new Set<string>()
  const links = new Set<string>()
  const pullRequests = new Map<string, TranscriptPullRequest>()
  const sideQuestions: SideQuestion[] = []

  for (const message of messages) {
    if (message.hidden) {
      continue
    }

    if (message.role === 'system') {
      const part = message.id.startsWith('btw-complete-') ? message.parts[0] : undefined
      const match = part?.type === 'text' ? SIDE_QUESTION_RE.exec(part.text) : null

      if (match) {
        sideQuestions.push({ answer: match[2].trim(), id: message.id, question: match[1] ?? '' })
      }

      continue
    }

    for (const part of message.parts) {
      let items = cache.get(part)

      if (!items) {
        items = readPart(part)
        cache.set(part, items)
      }

      items.files.forEach(file => files.add(file))

      for (const link of items.links) {
        const pr = PULL_REQUEST_RE.exec(link)

        if (pr) {
          pullRequests.set(pr[0], { number: Number(pr[2]), repo: pr[1], url: pr[0] })
        } else {
          links.add(link)
        }
      }
    }
  }

  const newestFiles = [...files].reverse()

  return {
    documents: newestFiles.filter(file => DOCUMENT_RE.test(file)),
    images: newestFiles.filter(file => IMAGE_RE.test(file)),
    links: [...links].reverse(),
    pullRequests: [...pullRequests.values()].reverse(),
    sideQuestions: sideQuestions.reverse()
  }
}
