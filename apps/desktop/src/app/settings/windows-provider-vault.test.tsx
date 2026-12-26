// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as HermesModule from '@/hermes'

const getEnvVars = vi.fn()
const listOAuthProviders = vi.fn()
const setEnvVar = vi.fn()
const deleteEnvVar = vi.fn()
const revealEnvVar = vi.fn()

vi.mock('@/hermes', async importOriginal => {
  const actual = await importOriginal<typeof HermesModule>()

  return {
    ...actual,
    deleteEnvVar: (...args: unknown[]) => deleteEnvVar(...args),
    getApiRequestConnection: () => 'local',
    getEnvVars: (...args: unknown[]) => getEnvVars(...args),
    listOAuthProviders: (...args: unknown[]) => listOAuthProviders(...args),
    revealEnvVar: (...args: unknown[]) => revealEnvVar(...args),
    setEnvVar: (...args: unknown[]) => setEnvVar(...args),
    disconnectOAuthProvider: vi.fn()
  }
})

import { ProvidersSettings } from './providers-settings'
import { useWindowsProviderVault } from './windows-provider-vault'

describe('Windows Vault status-only provider controls', () => {
  beforeEach(() => {
    getEnvVars.mockResolvedValue({
      OPENAI_API_KEY: {
        advanced: false,
        category: 'provider',
        description: 'OpenAI API key',
        is_password: true,
        is_set: true,
        provider: 'openai-api',
        provider_label: 'OpenAI',
        provider_primary: true,
        redacted_value: null,
        tools: [],
        url: null,
        vault_managed: true
      },
      OPENROUTER_API_KEY: {
        advanced: false,
        category: 'provider',
        description: 'OpenRouter API key',
        is_password: true,
        is_set: false,
        provider: 'openrouter',
        provider_label: 'OpenRouter',
        provider_primary: true,
        redacted_value: null,
        tools: [],
        url: null
      }
    })
    listOAuthProviders.mockResolvedValue({ providers: [] })
  })

  afterEach(() => {
    cleanup()
    Reflect.deleteProperty(window, 'hermesDesktop')
    vi.clearAllMocks()
  })

  it('renders native vault buttons instead of plaintext input for OPENAI_API_KEY when supported', async () => {
    const promptSet = vi.fn().mockResolvedValue({ status: 'saved', managed: true, configured: true })
    const status = vi.fn().mockResolvedValue({ supported: true, managed: true, configured: true })
    const remove = vi.fn().mockResolvedValue({ removed: true, managed: true, configured: false })

    Object.defineProperty(window, 'hermesDesktop', {
      configurable: true,
      value: {
        providerKeys: { status, promptSet, remove }
      }
    })

    render(
      <ProvidersSettings
        onClose={vi.fn()}
        onViewChange={vi.fn()}
        view="keys"
      />
    )

    expect(await screen.findByText('Configured in Windows Vault')).toBeTruthy()
    const replaceBtn = await screen.findByRole('button', { name: 'Replace key' })

    expect(screen.queryByPlaceholderText('Paste OpenAI key')).toBeNull()
    expect(screen.getByPlaceholderText('Paste OpenRouter key')).toBeTruthy()

    fireEvent.click(replaceBtn)
    await waitFor(() => expect(promptSet).toHaveBeenCalledWith({ connectionId: 'local', profile: 'default' }))
    expect(setEnvVar).not.toHaveBeenCalledWith('OPENAI_API_KEY', expect.anything(), expect.anything())
    expect(revealEnvVar).not.toHaveBeenCalled()
  })

  it('reports the vault status as unknown until main answers, and rechecks on demand', async () => {
    let answer: (value: { supported: boolean; managed: boolean; configured: boolean }) => void = () => undefined

    const status = vi
      .fn()
      .mockReturnValueOnce(new Promise(resolve => (answer = resolve)))
      .mockResolvedValue({ supported: true, managed: false, configured: false })

    ;(window as any).hermesDesktop = { providerKeys: { status, promptSet: vi.fn(), remove: vi.fn() } }

    const { result } = renderHook(() => useWindowsProviderVault({ varKey: 'OPENAI_API_KEY', profile: 'work' }))

    expect(result.current.checking).toBe(true)
    expect(result.current.supported).toBe(false)

    await act(async () => answer({ supported: false, managed: false, configured: false }))
    expect(result.current.checking).toBe(false)

    let rechecked: boolean | null = null
    await act(async () => {
      rechecked = await result.current.checkSupport()
    })
    expect(rechecked).toBe(true)
    expect(result.current.supported).toBe(true)
    expect(status).toHaveBeenLastCalledWith({ connectionId: 'local', profile: 'work' })
  })
})
