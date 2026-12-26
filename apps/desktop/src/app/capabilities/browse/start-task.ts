import type { NavigateFunction } from 'react-router'

import { requestComposerInsert } from '@/app/chat/composer/focus'
import { NEW_CHAT_ROUTE } from '@/app/routes'
import { requestFreshSession } from '@/store/profile'

/** Open a new task with the text already typed; the person still presses send.
 *  The delay lets the fresh draft mount, as the Autopilot projects page does. */
export function startTask(navigate: NavigateFunction, text: string): void {
  requestFreshSession()
  navigate(NEW_CHAT_ROUTE)
  window.setTimeout(() => requestComposerInsert(text, { target: 'main' }), 400)
}
