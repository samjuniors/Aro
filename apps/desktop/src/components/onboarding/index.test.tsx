import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $localModelsEnabled } from '@/store/local-models-flag'
import { $desktopOnboarding, type DesktopOnboardingState, type OnboardingContext } from '@/store/onboarding'
import { makeOAuthProvider } from '@/test/oauth-provider'
import type { OAuthProvider } from '@/types/hermes'

import { ApiKeyForm, Picker } from '.'

function setProviders(providers: OAuthProvider[]) {
  $desktopOnboarding.set({
    configured: false,
    flow: { status: 'idle' },
    mode: 'oauth',
    providers,
    reason: null,
    requested: false,
    firstRunSkipped: false,
    manual: false,
    localEndpoint: false,
    freeTierReady: false
  } satisfies DesktopOnboardingState)
}

const ctx: OnboardingContext = { requestGateway: async () => undefined as never }

afterEach(() => {
  cleanup()
  $localModelsEnabled.set(false)

  try {
    window.localStorage.clear()
  } catch {
    // jsdom localStorage should always be present; ignore if not.
  }

  $desktopOnboarding.set({
    configured: null,
    flow: { status: 'idle' },
    mode: 'oauth',
    providers: null,
    reason: null,
    requested: false,
    firstRunSkipped: false,
    manual: false,
    localEndpoint: false,
    freeTierReady: false
  })
})

describe('onboarding Picker', () => {
  it('shows the sign-in choices at once and the plan rows once providers load', () => {
    setProviders([])
    $desktopOnboarding.set({ ...$desktopOnboarding.get(), providers: null })
    render(<Picker ctx={ctx} />)
    expect(screen.getByRole('status', { name: '' }).textContent).toContain('Looking up providers')
    const labels = screen.getAllByRole('button').map(button => button.textContent ?? '')
    expect(labels.some(text => text.startsWith('Paste an API key'))).toBe(true)
    expect(labels.some(text => text.startsWith('More providers'))).toBe(true)
    expect(labels.at(-1)).toBe('Set up later')
  })

  it('leads with Claude and ChatGPT plan sign-in, Claude recommended', () => {
    setProviders([makeOAuthProvider('openai-codex', 'OpenAI'), makeOAuthProvider('anthropic', 'Anthropic')])
    render(<Picker ctx={ctx} />)
    const labels = screen.getAllByRole('button').map(button => button.textContent ?? '')
    expect(labels[0]).toContain('Continue with Claude')
    expect(labels[0]).toContain('Recommended')
    expect(labels[1]).toContain('Continue with ChatGPT')
  })

  it('offers running a model locally when local models are available', () => {
    $localModelsEnabled.set(true)
    setProviders([makeOAuthProvider('openai-codex', 'OpenAI')])
    render(<Picker ctx={ctx} />)
    expect(screen.getByRole('button', { name: /Run on this computer/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /More providers/ }))
    const rows = screen.getAllByRole('button').map(button => button.textContent ?? '')
    const local = rows.findIndex(text => text.includes('Run models locally'))
    const cloud = rows.findIndex(text => text.includes('ChatGPT or Codex Subscription'))
    expect(local).toBeGreaterThanOrEqual(0)
    expect(cloud).toBeGreaterThan(local)
  })

  it('returns to the local setup, not the welcome, when remounted mid-setup', () => {
    $localModelsEnabled.set(true)
    setProviders([])
    $desktopOnboarding.set({ ...$desktopOnboarding.get(), mode: 'local' })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Picker ctx={ctx} />
      </QueryClientProvider>
    )
    expect(screen.queryByRole('button', { name: /More providers/ })).toBeNull()
  })

  it('hides unconnected Nous from onboarding More providers by default', () => {
    setProviders([makeOAuthProvider('nous', 'Nous Portal'), makeOAuthProvider('openai-codex', 'OpenAI')])
    render(<Picker ctx={ctx} />)
    expect(screen.queryByText('Nous Portal')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /More providers/ }))
    expect(screen.getByRole('button', { name: /ChatGPT or Codex Subscription/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Nous Portal/ })).toBeNull()
    expect(screen.queryByText('Recommended')).toBeNull()
  })

  it('offers deferral on key setup and persists the skip', () => {
    setProviders([makeOAuthProvider('nous', 'Nous Portal')])
    render(<Picker ctx={ctx} />)
    fireEvent.click(screen.getByRole('button', { name: /Paste an API key/ }))
    expect(screen.getByRole('combobox')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Set up later' }))
    expect($desktopOnboarding.get().firstRunSkipped).toBe(true)
    expect(window.localStorage.getItem('hermes-onboarding-skipped-v1')).toBe('1')
  })

  it('hides "choose later" in manual (add-provider) mode', () => {
    setProviders([makeOAuthProvider('nous', 'Nous Portal')])
    $desktopOnboarding.set({ ...$desktopOnboarding.get(), manual: true })
    render(<Picker ctx={ctx} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add API Key' }))
    expect(screen.queryByRole('button', { name: 'Set up later' })).toBeNull()
  })
})

describe('ApiKeyForm manual local-model fallback', () => {
  it('reveals the model-name input only after the endpoint enumerates no models, then forwards the name', async () => {
    // First Connect: reachable endpoint, empty /v1/models — the wizard must ask
    // for a manual model name instead of dead-ending. Second Connect: the typed
    // name is forwarded as the 5th onSave argument.
    const onSave = vi
      .fn<
        (
          envKey: string,
          value: string,
          name: string,
          apiKey?: string,
          modelName?: string
        ) => Promise<{ message?: string; needsModelInput?: boolean; ok: boolean }>
      >()
      .mockResolvedValueOnce({
        ok: false,
        needsModelInput: true,
        message: "Connected, but it didn't enumerate any models at /v1/models."
      })
      .mockResolvedValueOnce({ ok: true })

    render(<ApiKeyForm canGoBack={false} initialEnvKey="OPENAI_BASE_URL" onBack={() => undefined} onSave={onSave} />)

    fireEvent.change(screen.getByPlaceholderText('http://127.0.0.1:11434/v1'), {
      target: { value: 'https://api.cohere.ai/compatibility/v1' }
    })

    // Hidden on the happy path — discovery hasn't failed yet.
    expect(screen.queryByPlaceholderText('Model name (e.g. command-a-plus-05-2026)')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Model name (e.g. command-a-plus-05-2026)')).toBeTruthy()
    })

    fireEvent.change(screen.getByPlaceholderText('Model name (e.g. command-a-plus-05-2026)'), {
      target: { value: 'command-a-plus-05-2026' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))

    await waitFor(() => {
      // apiKey is the (empty) local-key field, forwarded as-is for the local option.
      expect(onSave).toHaveBeenLastCalledWith(
        'OPENAI_BASE_URL',
        'https://api.cohere.ai/compatibility/v1',
        'Local / custom endpoint',
        '',
        'command-a-plus-05-2026'
      )
    })
  })
})
