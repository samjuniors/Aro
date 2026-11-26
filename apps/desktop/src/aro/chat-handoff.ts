import { getVisibleComposerSurfaceId, requestComposerInsertAcked } from '@/app/chat/composer/focus'
import { NEW_CHAT_ROUTE, sessionRoute } from '@/app/routes'
import { notify } from '@/store/notifications'
import { requestRoute } from '@/store/recovery-requests'
import { $selectedStoredSessionId } from '@/store/session'

/**
 * Wait for the chat composer the caller just routed to, then append `text` to its draft.
 * Resolves false, never throwing, when no composer shows up in time or none claims the text.
 */
export async function insertIntoChatComposer(text: string, timeoutMs = 2000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs

  while (!getVisibleComposerSurfaceId('main')) {
    if (Date.now() >= deadline) {
      return false
    }

    await new Promise(resolve => window.setTimeout(resolve, 50))
  }

  return requestComposerInsertAcked(text, { mode: 'block', target: 'main' })
}

/**
 * Board/review actions that are the agent's job (split a task, fix a hunk) hand a request to the
 * session's chat: open it, put the request in the composer for the user to send. A warning, not a
 * fake success, when the composer never claims it.
 */
export async function handRequestToChat(text: string, unavailableMessage: string): Promise<boolean> {
  const storedId = $selectedStoredSessionId.get()

  requestRoute(storedId ? sessionRoute(storedId) : NEW_CHAT_ROUTE)

  const inserted = await insertIntoChatComposer(text)

  if (!inserted) {
    notify({ kind: 'warning', message: unavailableMessage })
  }

  return inserted
}
