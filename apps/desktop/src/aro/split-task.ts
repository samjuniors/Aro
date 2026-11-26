import { getVisibleComposerSurfaceId, requestComposerInsertAcked } from '@/app/chat/composer/focus'

/**
 * The Tasks board is the agent's live todo list, so a real "split" is the agent rewriting its todos.
 * The board hands the request to the chat the caller just navigated to: wait for that composer to
 * become visible, then append the request to its draft (the user reviews and sends it).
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
