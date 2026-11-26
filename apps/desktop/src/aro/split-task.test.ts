import { describe, expect, it } from 'vitest'

import { insertIntoChatComposer } from './split-task'

describe('insertIntoChatComposer', () => {
  it('reports failure instead of pretending, when no chat composer ever becomes visible', async () => {
    const started = Date.now()

    await expect(insertIntoChatComposer('Split this task', 150)).resolves.toBe(false)
    expect(Date.now() - started).toBeGreaterThanOrEqual(140)
  })
})
