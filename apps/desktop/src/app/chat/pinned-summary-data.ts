import { useStore } from '@nanostores/react'
import { useMemo } from 'react'

import { referenceRe, unquoteReferenceValue } from '@/components/assistant-ui/reference-kinds'
import type { ChatMessage } from '@/lib/chat-messages'
import type { TodoItem } from '@/lib/todos'
import { useStoreSelector } from '@/lib/use-session-slice'
import { $artifactRegistry, type ArtifactRecord } from '@/store/artifacts'
import { $statusItemsBySession, type ComposerStatusItem } from '@/store/composer-status'
import { $prBranchBySession, $pullRequestsByBranch, sessionPrKey } from '@/store/pull-requests'
import { $sessions } from '@/store/session'
import { $sessionStates } from '@/store/session-states'
import { $todosBySession } from '@/store/todos'

import { transcriptItems } from './pinned-summary-transcript'
import { useSessionView } from './session-view'

export interface SummarySource {
  id: string
  label: string
  path: string
  kind: string
  /** Attached to a message, rather than named inside its text. */
  attached: boolean
}

const EMPTY_ARTIFACTS: ArtifactRecord[] = []
const EMPTY_MESSAGES: ChatMessage[] = []
const EMPTY_ITEMS: ComposerStatusItem[] = []
const EMPTY_TODOS: TodoItem[] = []

export function summarySources(messages: readonly ChatMessage[]): SummarySource[] {
  const sources = new Map<string, SummarySource>()

  for (const message of messages) {
    if (message.role !== 'user') {
      continue
    }

    // Only explicit references and persisted attachments are evidence of context.
    const attached = new Set(message.attachmentRefs)
    const refs = [...attached]

    for (const part of message.parts) {
      if (part.type === 'text') {
        refs.push(...Array.from(part.text.matchAll(referenceRe()), match => match[0]))
      }
    }

    for (const ref of refs) {
      const match = referenceRe().exec(ref)
      const kind = match?.[1] ?? 'image'

      if (!['file', 'folder', 'image', 'url'].includes(kind)) {
        continue
      }

      const path = unquoteReferenceValue(match?.[2] ?? ref)

      // Inline image payloads are real attachments but must not become labels/URLs.
      const label = path.startsWith('data:')
        ? 'Attached image'
        : path.replace(/\\/g, '/').split('/').filter(Boolean).at(-1) || path

      sources.set(ref, { attached: attached.has(ref) || Boolean(sources.get(ref)?.attached), id: ref, kind, label, path })
    }
  }

  return [...sources.values()]
}

export function usePinnedSummaryData(sessionKey: string) {
  const view = useSessionView()
  const runtimeId = useStore(view.$runtimeId)
  const storedId = useStore(view.$storedId)
  const viewMessages = useStore(view.$messages)
  const cwd = useStore(view.$cwd)
  const sessions = useStore($sessions)
  const pullRequests = useStore($pullRequestsByBranch)
  const prBranches = useStore($prBranchBySession)
  const ownsView = runtimeId === sessionKey || storedId === sessionKey

  const ownerRuntime = useStoreSelector($sessionStates, states =>
    ownsView
      ? runtimeId
      : Object.keys(states).find(id => id === sessionKey || states[id]?.storedSessionId === sessionKey)
  )

  const ownMessages = useStoreSelector(
    $sessionStates,
    states => states[ownerRuntime ?? sessionKey]?.messages ?? EMPTY_MESSAGES
  )

  const messages = ownsView ? viewMessages : ownMessages
  const session = sessions.find(item => item.id === sessionKey || (item.id === storedId && ownsView))
  const prKey = session && (prBranches[session.id] ?? sessionPrKey(session))

  const items = useStoreSelector(
    $statusItemsBySession,
    statuses => (ownerRuntime && statuses[ownerRuntime]) || statuses[sessionKey] || EMPTY_ITEMS
  )

  const todos = useStoreSelector(
    $todosBySession,
    lists => (ownerRuntime && lists[ownerRuntime]) || lists[sessionKey] || EMPTY_TODOS
  )

  // Cards register under the stored id, or the runtime id before the chat is saved.
  const artifacts = useStoreSelector(
    $artifactRegistry,
    registry =>
      (ownsView && storedId && registry[storedId]) ||
      (ownerRuntime && registry[ownerRuntime]) ||
      registry[sessionKey] ||
      EMPTY_ARTIFACTS
  )

  const sources = useMemo(() => summarySources(messages), [messages])
  const transcript = useMemo(() => transcriptItems(messages), [messages])
  const pullRequest = prKey ? pullRequests[prKey] : undefined

  return {
    ...transcript,
    artifacts,
    cwd: ownsView ? cwd : (session?.cwd ?? ''),
    // This chat's own pull request leads; the ones it linked to follow, titled when we already know them.
    pullRequests: [
      ...(pullRequest ? [{ known: pullRequest, number: pullRequest.number, repo: '', url: pullRequest.url }] : []),
      ...transcript.pullRequests
        .filter(pr => pr.url !== pullRequest?.url)
        .map(pr => ({ ...pr, known: Object.values(pullRequests).find(item => item.url === pr.url) }))
    ],
    sources,
    todos,
    processes: items.filter(item => item.type === 'background'),
    goal: items.find(item => item.type === 'goal'),
    agents: items.filter(item => item.type === 'subagent'),
    pullRequest
  }
}
