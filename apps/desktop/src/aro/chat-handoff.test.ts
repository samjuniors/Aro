import { describe, expect, it } from 'vitest'

import { sessionRoute } from '@/app/routes'
import { $notifications } from '@/store/notifications'
import { $routeRequest } from '@/store/recovery-requests'
import { $selectedStoredSessionId } from '@/store/session'

import { handRequestToChat, insertIntoChatComposer } from './chat-handoff'

describe('chat handoff', () => {
  it('reports failure instead of pretending, when no chat composer ever becomes visible', async () => {
    const started = Date.now()

    await expect(insertIntoChatComposer('Split this task', 150)).resolves.toBe(false)
    expect(Date.now() - started).toBeGreaterThanOrEqual(140)
  })

  it("routes to the selected session's chat and warns when the request could not be handed over", async () => {
    $selectedStoredSessionId.set('stored-1')

    await expect(handRequestToChat('Fix this hunk', 'Could not open the chat composer')).resolves.toBe(false)
    expect($routeRequest.get()?.path).toBe(sessionRoute('stored-1'))
    expect(
      $notifications.get().some(n => n.kind === 'warning' && n.message === 'Could not open the chat composer')
    ).toBe(true)
  }, 5_000)
})
