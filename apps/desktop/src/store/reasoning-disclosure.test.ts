import { beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  window.localStorage.clear()
})

it('rests reasoning collapsed, even where an older build auto-saved the expanded default', async () => {
  window.localStorage.setItem('hermes.desktop.reasoning.collapsedByDefault', 'false')

  const { $reasoningCollapsedByDefault, $showReasoning } = await import('./reasoning-disclosure')

  expect($reasoningCollapsedByDefault.get()).toBe(true)
  expect($showReasoning.get()).toBe(true)
})

it('remembers a user who chose expanded reasoning', async () => {
  const first = await import('./reasoning-disclosure')
  first.setReasoningCollapsedByDefault(false)
  vi.resetModules()

  const second = await import('./reasoning-disclosure')
  expect(second.$reasoningCollapsedByDefault.get()).toBe(false)
})
