import type * as ProfileStore from '@/store/profile'
import type * as SessionStore from '@/store/session'

vi.mock('@/store/profile', async importOriginal => {
  const actual = await importOriginal<typeof ProfileStore>()
  const { atom } = await import('nanostores')

  return {
    ...actual,
    $activeGatewayProfile: atom<string>('default')
  }
})
vi.mock('@/store/session', async importOriginal => {
  const actual = await importOriginal<typeof SessionStore>()
  const { atom } = await import('nanostores')

  return {
    ...actual,
    $connection: atom(null),
    $defaultReasoningEffort: atom<string>('medium'),
    $currentModelSource: atom<string>('manual')
  }
})
vi.mock('react-router', () => ({
  useNavigate: () => vi.fn()
}))

import type { QueryClient } from '@tanstack/react-query'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { queryClient } from '@/lib/query-client'
import { $currentModel, $currentProvider, $currentReasoningEffort } from '@/store/session'

import { AroModelMenuPanel, resolveMaxReasoningEffortIndex } from './aro-model-menu-panel'
import { ModelMenuCloseContext } from './model-menu-panel'

describe('resolveMaxReasoningEffortIndex', () => {
  it('returns 0 when supportsReasoning is false', () => {
    expect(resolveMaxReasoningEffortIndex('google', 'gemini-1.5-flash', false)).toBe(0)
  })

  it('caps bounded reasoning models at index 3 (High)', () => {
    // Claude models
    expect(resolveMaxReasoningEffortIndex('anthropic', 'claude-3-7-sonnet', true)).toBe(3)
    expect(resolveMaxReasoningEffortIndex('anthropic', 'claude-sonnet-4', true)).toBe(3)
    // Grok
    expect(resolveMaxReasoningEffortIndex('xai', 'grok-beta', true)).toBe(3)
    // Kimi K2
    expect(resolveMaxReasoningEffortIndex('moonshot', 'kimi-k2', true)).toBe(3)
  })

  it('allows uncapped models to reach index 4 (Ultra)', () => {
    expect(resolveMaxReasoningEffortIndex('openai', 'o1', true)).toBe(4)
    expect(resolveMaxReasoningEffortIndex('openai', 'o3-mini', true)).toBe(4)
    expect(resolveMaxReasoningEffortIndex('deepseek', 'deepseek-r1', true)).toBe(4)
  })

  it('clamps to effortWire returned by the gateway route', () => {
    expect(resolveMaxReasoningEffortIndex('openai', 'o1', true, 'high')).toBe(3)
    expect(resolveMaxReasoningEffortIndex('openai', 'o1', true, 'low')).toBe(1)
    expect(resolveMaxReasoningEffortIndex('openai', 'o1', true, 'minimal')).toBe(0)
  })
})

describe('AroModelMenuPanel component', () => {
  const selectModelMock = vi.fn()
  const requestGatewayMock = vi.fn()

  beforeEach(() => {
    queryClient.clear()
    $currentModel.set('claude-3-7-sonnet')
    $currentProvider.set('anthropic')
    $currentReasoningEffort.set('medium')
    selectModelMock.mockClear()
    requestGatewayMock.mockClear()
  })

  afterEach(() => {
    cleanup()
    queryClient.clear()
  })

  function renderPanel(
    props: {
      model?: string
      provider?: string
      effort?: string
      supportsReasoning?: boolean
    } = {}
  ) {
    const client: QueryClient = queryClient

    return render(
      <QueryClientProvider client={client}>
        <AroModelMenuPanel onSelectModel={selectModelMock} profile="default" requestGateway={requestGatewayMock}>
          <div data-testid="catalog-children">
            <ModelMenuCloseContext.Consumer>
              {close => (
                <button data-testid="select-child-model" onClick={() => close?.()} type="button">
                  Select Child Model
                </button>
              )}
            </ModelMenuCloseContext.Consumer>
          </div>
        </AroModelMenuPanel>
      </QueryClientProvider>
    )
  }

  it('shows the effort notches right away, capped at the model ceiling', async () => {
    renderPanel()

    expect(screen.getByTestId('aro-model-head')).not.toBeNull()
    const group = screen.getByRole('radiogroup', { name: 'Effort' })
    const notches = Array.from(group.querySelectorAll('[role="radio"]'))
    expect(notches).toHaveLength(5)
    expect(screen.getByRole('radio', { name: 'Medium' }).getAttribute('aria-checked')).toBe('true')
    // claude-3-7-sonnet tops out at High, so Ultra is locked.
    expect(screen.getByRole('radio', { name: 'Ultra' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('radio', { name: 'High' }).hasAttribute('disabled')).toBe(false)
  })

  it('renders the prototype Toggle component for Thinking and toggles effort', async () => {
    renderPanel()

    const toggle = screen.getByRole('switch', { name: /Toggle thinking/i })
    expect(toggle).not.toBeNull()
    fireEvent.click(toggle)
  })

  it('renders direct response notice for non-reasoning models like gpt-4o', async () => {
    $currentModel.set('gpt-4o')
    $currentProvider.set('openai')
    renderPanel({ model: 'gpt-4o', provider: 'openai' })

    expect(screen.queryByRole('radiogroup', { name: 'Effort' })).toBeNull()
    expect(screen.getByText(/Direct response model/i)).not.toBeNull()
    // The catalog is always open, so there is nothing to "browse" into.
    expect(screen.getByTestId('catalog-children')).not.toBeNull()
  })

  it('picking an effort notch does not throw and keeps the menu open', async () => {
    renderPanel()

    fireEvent.click(screen.getByRole('radio', { name: 'High' }))
    expect(screen.getByRole('radiogroup', { name: 'Effort' })).not.toBeNull()
  })

  it('keeps the catalog open and closes the parent menu when a model is picked', async () => {
    const close = vi.fn()
    render(
      <QueryClientProvider client={queryClient}>
        <ModelMenuCloseContext.Provider value={close}>
          <AroModelMenuPanel onSelectModel={selectModelMock} profile="default" requestGateway={requestGatewayMock}>
            <ModelMenuCloseContext.Consumer>
              {closeMenu => (
                <button data-testid="select-child-model" onClick={() => closeMenu?.()} type="button">
                  Select Child Model
                </button>
              )}
            </ModelMenuCloseContext.Consumer>
          </AroModelMenuPanel>
        </ModelMenuCloseContext.Provider>
      </QueryClientProvider>
    )

    fireEvent.click(screen.getByTestId('select-child-model'))
    expect(close).toHaveBeenCalledTimes(1)
  })
})
