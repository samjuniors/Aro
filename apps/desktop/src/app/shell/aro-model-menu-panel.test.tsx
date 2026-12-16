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

import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { modelOptionsQueryKey } from '@/lib/model-options'
import { queryClient } from '@/lib/query-client'
import { $currentModel, $currentProvider, $currentReasoningEffort } from '@/store/session'

import {
  AroModelMenuPanel,
  AroThinkingSwitch,
  modelRole,
  resolveMaxReasoningEffortIndex
} from './aro-model-menu-panel'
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

describe('modelRole', () => {
  it('gives each model a plain job from its id', () => {
    expect(modelRole('claude-opus-4-8', false)).toBe('hardest')
    expect(modelRole('claude-haiku-4-5', false)).toBe('fastest')
    expect(modelRole('claude-sonnet-4-6', false)).toBe('everyday')
    expect(modelRole('deepseek-r1', false)).toBe('reasoning')
    expect(modelRole('anything', true)).toBe('local')
    expect(modelRole('mystery-model', false)).toBeNull()
  })
})

const CATALOG = {
  providers: [
    {
      models: ['claude-sonnet-4-6', 'claude-opus-4-8', 'claude-haiku-4-5'],
      name: 'Anthropic',
      slug: 'anthropic'
    },
    { auth_type: 'local', models: ['qwen2.5-coder-7b'], name: 'Local', slug: 'llamacpp' }
  ]
}

const selectModelMock = vi.fn()
const requestGatewayMock = vi.fn(async () => CATALOG)

function inOpenMenu(node: React.ReactNode, close = vi.fn()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <DropdownMenu open>
        <DropdownMenuTrigger>open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <ModelMenuCloseContext.Provider value={close}>{node}</ModelMenuCloseContext.Provider>
        </DropdownMenuContent>
      </DropdownMenu>
    </QueryClientProvider>
  )
}

const hostProps = { onSelectModel: selectModelMock, profile: 'default', requestGateway: requestGatewayMock as never }

describe('AroModelMenuPanel', () => {
  beforeEach(() => {
    queryClient.clear()
    queryClient.setQueryData(modelOptionsQueryKey('default', null), CATALOG)
    $currentModel.set('claude-sonnet-4-6')
    $currentProvider.set('anthropic')
    $currentReasoningEffort.set('medium')
    selectModelMock.mockClear()
  })

  afterEach(() => {
    cleanup()
    queryClient.clear()
  })

  it('opens on a short list of models with plain job labels', async () => {
    inOpenMenu(
      <AroModelMenuPanel {...hostProps}>
        <div data-testid="catalog-children" />
      </AroModelMenuPanel>
    )

    expect(await screen.findByText('Recent')).not.toBeNull()
    expect(screen.getByText('Everyday coding')).not.toBeNull()
    expect(screen.getByText('Hardest problems, slower')).not.toBeNull()
    expect(screen.queryByTestId('catalog-children')).toBeNull()
  })

  it('searches every connected model', async () => {
    inOpenMenu(<AroModelMenuPanel {...hostProps} />)

    fireEvent.change(await screen.findByRole('textbox', { name: 'Search all models' }), { target: { value: 'qwen' } })

    expect(await screen.findByText('Runs on this computer')).not.toBeNull()
    expect(screen.queryByText('Everyday coding')).toBeNull()
  })

  it('switches model and closes when a row is picked', async () => {
    const close = vi.fn()
    inOpenMenu(<AroModelMenuPanel {...hostProps} />, close)

    fireEvent.click(await screen.findByText('Hardest problems, slower'))

    await waitFor(() =>
      expect(selectModelMock).toHaveBeenCalledWith(expect.objectContaining({ model: 'claude-opus-4-8', provider: 'anthropic' }))
    )
    expect(close).toHaveBeenCalled()
  })

  it('opens the full catalog one step away and comes back', async () => {
    inOpenMenu(
      <AroModelMenuPanel {...hostProps}>
        <div data-testid="catalog-children" />
      </AroModelMenuPanel>
    )

    fireEvent.click(await screen.findByText('All providers and models'))
    expect(screen.getByTestId('catalog-children')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.queryByTestId('catalog-children')).toBeNull()
  })
})

describe('AroThinkingSwitch', () => {
  beforeEach(() => {
    queryClient.clear()
    queryClient.setQueryData(modelOptionsQueryKey('default', null), CATALOG)
    $currentModel.set('claude-3-7-sonnet')
    $currentProvider.set('anthropic')
    $currentReasoningEffort.set('medium')
  })

  afterEach(() => {
    cleanup()
    queryClient.clear()
  })

  function renderSwitch() {
    return render(
      <QueryClientProvider client={queryClient}>
        <AroThinkingSwitch {...hostProps} />
      </QueryClientProvider>
    )
  }

  it('shows Quick, Balanced and Deep with the current level checked', () => {
    renderSwitch()

    expect(screen.getByRole('radiogroup', { name: 'Thinking' })).not.toBeNull()
    expect(screen.getByRole('radio', { name: 'Balanced' }).getAttribute('aria-checked')).toBe('true')
  })

  it('sets the effort in one click', () => {
    renderSwitch()

    act(() => {
      fireEvent.click(screen.getByRole('radio', { name: 'Deep' }))
    })

    expect($currentReasoningEffort.get()).toBe('high')
    expect(screen.getByRole('radio', { name: 'Deep' }).getAttribute('aria-checked')).toBe('true')
  })

  it('names a rarer level on the more button', () => {
    $currentReasoningEffort.set('none')
    renderSwitch()

    expect(screen.getByRole('button', { name: 'More thinking options' }).textContent).toBe('Thinking off')
  })

  it('renders nothing for a model without reasoning', () => {
    $currentModel.set('gpt-4o')
    $currentProvider.set('openai')
    renderSwitch()

    expect(screen.queryByRole('radiogroup', { name: 'Thinking' })).toBeNull()
  })
})
