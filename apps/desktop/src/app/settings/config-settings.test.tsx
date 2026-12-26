import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { atom } from 'nanostores'
import { createRef } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ConfigApi from '@/api/config'
import { settleConfirm } from '@/store/confirm'
import { $settingsRequestProfile } from '@/store/settings-scope'

import type { ConfigSettings as ConfigSettingsType } from './config-settings'

// The vi.mock factory below replaces the computed (read-only) atom with a
// writable one; narrow the import back so tests can drive it.
const scopeProfileMock = $settingsRequestProfile as unknown as { set: (value: string) => void }

const getHermesConfigRecord = vi.fn()
const getHermesConfigSchema = vi.fn()
const saveHermesConfig = vi.fn()
const getElevenLabsVoices = vi.fn()

// Keep the real read-origin helpers (WeakMap peek/bind) live: the shared
// config hook reaches them through the barrel, and a bare mock would throw.
vi.mock('@/hermes', async () => ({
  ...(await vi.importActual<typeof ConfigApi>('@/api/config')),
  // use-config-record folds the scope into its cache key via the barrel; the
  // real one is a pure string fold, mirrored here for the string scopes this
  // suite passes.
  profileScopeKey: (scope?: unknown) => (typeof scope === 'string' && scope.trim()) || 'default',
  getHermesConfigRecord: (profile?: string) => getHermesConfigRecord(profile),
  getHermesConfigSchema: () => getHermesConfigSchema(),
  saveHermesConfig: (...args: Parameters<typeof ConfigApi.saveHermesConfig>) => saveHermesConfig(...args),
  getElevenLabsVoices: () => getElevenLabsVoices(),
  getProfiles: async () => ({ profiles: [] }),
  setApiRequestProfile: () => {}
}))

vi.mock('../hooks/use-on-profile-switch', () => ({
  useOnProfileSwitch: () => {}
}))

// The real stores pull in the gateway/profile stack, which needs a live
// backend connection. This page only reads the "applies to" scope override
// and the repo-discovery signature, neither of which this test touches. The
// scope chip it renders also reads the selected profile and the loud-note
// selector, so those are stubbed to the single-profile default shape.
vi.mock('@/store/settings-scope', () => ({
  // The real store derives this from the displayed $settingsScopeProfile
  // (never undefined for a real profile — settings-scope.test.ts pins that);
  // here it is a plain atom so the page's threading of it can be driven.
  $settingsRequestProfile: atom<string | undefined>('default'),
  $settingsScopeEditsNonDefault: atom(false),
  $settingsScopeOverride: atom<null | string>(null),
  $settingsScopeProfile: atom<string>('default')
}))

vi.mock('@/store/projects', () => ({
  $worktreeRefreshToken: atom(0),
  repoDiscoveryPolicyFromConfig: () => ({ enabled: true, roots: [], exclude_paths: [] }),
  repoDiscoveryPolicySignature: (policy: unknown) => JSON.stringify(policy),
  scanAndRecordRepos: vi.fn().mockResolvedValue(undefined)
}))

// The module graph behind ConfigSettings is large (1.5s cold here, >10s on a
// saturated CI runner); load it once under the hook timeout so the 15s test
// budget is spent on the autosave behaviour, not on transform + import.
let ConfigSettings: typeof ConfigSettingsType

beforeAll(async () => {
  ;({ ConfigSettings } = await import('./config-settings'))
}, 180_000)

beforeEach(() => {
  scopeProfileMock.set('default')
  getElevenLabsVoices.mockResolvedValue({ available: false })
  getHermesConfigSchema.mockResolvedValue({ fields: {} })
  saveHermesConfig.mockResolvedValue({ ok: true })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderConfigSettings(activeSectionId = 'safety', route = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const importInputRef = createRef<HTMLInputElement>()

  render(
    <MemoryRouter initialEntries={[route]}>
      <QueryClientProvider client={client}>
        <ConfigSettings activeSectionId={activeSectionId} importInputRef={importInputRef} />
      </QueryClientProvider>
    </MemoryRouter>
  )

  return { importInputRef }
}

describe('ConfigSettings autosave', () => {
  it('sends edited-field preconditions when the OLYQA backend advertises guarded writes', async () => {
    getHermesConfigSchema.mockResolvedValue({
      fields: {},
      capabilities: { conditional_config_updates: true }
    })
    getHermesConfigRecord.mockResolvedValue({
      checkpoints: { enabled: false },
      approvals: { mode: 'manual' }
    })

    renderConfigSettings()
    fireEvent.click(await screen.findByRole('switch'))

    await waitFor(() => expect(saveHermesConfig).toHaveBeenCalledWith(
      { checkpoints: { enabled: true } },
      'default',
      {
        expectedFields: [
          { path: ['checkpoints', 'enabled'], present: true, value: false }
        ]
      }
    ))
  })

  it('shows a recoverable error instead of silently pretending a rejected write succeeded', async () => {
    getHermesConfigSchema.mockResolvedValue({
      fields: {},
      capabilities: { conditional_config_updates: true }
    })
    getHermesConfigRecord.mockResolvedValue({ checkpoints: { enabled: false } })
    saveHermesConfig.mockRejectedValueOnce(new Error('409 config conflict'))

    renderConfigSettings()
    fireEvent.click(await screen.findByRole('switch'))

    expect((await screen.findByText(/latest Settings edit was not saved/)).textContent).toContain('not saved')
    expect(screen.getByRole('button', { name: 'Reload latest' })).toBeTruthy()
  })

  it('keeps the unsaved edit if the backend cannot reload the latest configuration', async () => {
    getHermesConfigRecord.mockResolvedValue({ checkpoints: { enabled: false } })
    saveHermesConfig.mockRejectedValueOnce(new Error('409 config conflict'))

    renderConfigSettings()
    const toggle = await screen.findByRole('switch')
    fireEvent.click(toggle)
    const reload = await screen.findByRole('button', { name: 'Reload latest' })

    getHermesConfigRecord.mockRejectedValueOnce(new Error('offline'))
    fireEvent.click(reload)
    await act(async () => settleConfirm(true))

    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText(/latest Settings edit was not saved/)).toBeTruthy()

    fireEvent.click(reload)
    await act(async () => settleConfirm(true))
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'))
    expect(screen.queryByRole('button', { name: 'Reload latest' })).toBeNull()
  })

  it('shows saved policy preferences without implying they are enforced runtime policy', async () => {
    getHermesConfigRecord.mockResolvedValue({
      approvals: { mode: 'smart' },
      security: { redact_secrets: true },
      checkpoints: { enabled: false }
    })

    renderConfigSettings('safety')

    const summary = await screen.findByRole('region', { name: 'Saved security preferences' })
    expect(summary.textContent).toContain('Smart approvals configured')
    expect(summary.textContent).toContain('Runtime policy')
    expect(summary.textContent).toContain('Configured off')
    expect(saveHermesConfig).not.toHaveBeenCalled()
  })

  it.each([
    ['workspace', 'Preferred Git merge strategy'],
    ['advanced', 'Experimental OLYQA capabilities']
  ])('keeps device-local %s preferences available on a disconnected backend', async (section, label) => {
    getHermesConfigRecord.mockRejectedValue(new Error('offline'))
    renderConfigSettings(section)

    expect(await screen.findByText(label)).toBeTruthy()
    expect(screen.getByText(/Device-local preferences remain available/)).toBeTruthy()
    expect(saveHermesConfig).not.toHaveBeenCalled()
  })

  it('labels unset STT Automatic and edits an explicitly linked model without selecting a provider', async () => {
    HTMLElement.prototype.scrollIntoView = vi.fn()
    const original = { stt: { enabled: true, local: { model: 'saved-local' }, deepinfra: { model: 'saved-cloud' } } }

    getHermesConfigRecord.mockResolvedValue(original)
    renderConfigSettings('voice', '/?field=stt.deepinfra.model')

    expect(await screen.findByText('Automatic')).toBeTruthy()
    const model = await screen.findByDisplayValue('saved-cloud')

    expect(window.document.getElementById('setting-field-stt.local.model')).toBeNull()
    expect(saveHermesConfig).not.toHaveBeenCalled()
    fireEvent.change(model, { target: { value: 'edited-cloud' } })
    await waitFor(() => expect(saveHermesConfig).toHaveBeenCalledWith(
      { stt: { deepinfra: { model: 'edited-cloud' } } }, 'default'
    ))
    expect(original.stt).not.toHaveProperty('provider')
  })
  it.each(['tts', 'stt'] as const)(
    'reveals a linked inactive %s field without activating its provider',
    async domain => {
      scopeProfileMock.set('linked-owner')

      const original = {
        tts: { provider: 'edge', edge: { voice: 'edge-saved' }, deepinfra: { model: 'linked-tts' } },
        stt: { enabled: false, provider: 'local', local: { model: 'base' }, deepinfra: { model: 'linked-stt' } }
      }

      getHermesConfigRecord.mockResolvedValue(original)
      Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() })
      renderConfigSettings('voice', `/settings?field=${domain}.deepinfra.model`)

      const input = await screen.findByDisplayValue(`linked-${domain}`)
      expect(saveHermesConfig).not.toHaveBeenCalled()
      // The target remains editable after its one-shot URL parameter is consumed.
      fireEvent.change(input, { target: { value: 'edited-inactive' } })
      await waitFor(() =>
        expect(saveHermesConfig).toHaveBeenCalledWith(
          { [domain]: { deepinfra: { model: 'edited-inactive' } } },
          'linked-owner'
        )
      )
      expect(screen.getByDisplayValue('edited-inactive')).toBeTruthy()
      expect(original.tts.provider).toBe('edge')
      expect(original.stt).toMatchObject({ enabled: false, provider: 'local' })
    }
  )
  it('edits the selected DeepInfra transcription model without overwriting other voice settings', async () => {
    scopeProfileMock.set('voice-owner')

    const original = {
      stt: { enabled: true, provider: 'deepinfra', local: { model: 'base' }, deepinfra: { model: 'saved-stt' } },
      tts: { provider: 'edge', edge: { voice: 'saved-voice' } },
      agent: { max_turns: 17 }
    }

    getHermesConfigRecord.mockResolvedValue(original)
    renderConfigSettings('voice')

    const model = await screen.findByDisplayValue('saved-stt')
    expect(window.document.getElementById('setting-field-stt.local.model')).toBeNull()
    fireEvent.change(model, { target: { value: 'custom-stt-model' } })

    await waitFor(() =>
      expect(saveHermesConfig).toHaveBeenCalledWith(
        { stt: { deepinfra: { model: 'custom-stt-model' } } },
        'voice-owner'
      )
    )
    expect(original.stt.deepinfra.model).toBe('saved-stt')
    expect(original.tts.edge.voice).toBe('saved-voice')
  })

  it('imports both OLYQA and legacy backup filenames without losing unrelated configuration', async () => {
    const original = { checkpoints: { enabled: false }, other: 'preserved' }
    getHermesConfigRecord.mockResolvedValue(original)

    for (const name of ['aro-config.json', 'hermes-config.json']) {
      const { importInputRef } = renderConfigSettings()
      await screen.findByRole('switch')

      const imported = { ...original, checkpoints: { enabled: true } }
      const file = new File([JSON.stringify(imported)], name, { type: 'application/json' })
      fireEvent.change(importInputRef.current!, { target: { files: [file] } })

      await waitFor(() => expect(saveHermesConfig).toHaveBeenCalledWith({ checkpoints: { enabled: true } }, 'default'))
      expect(saveHermesConfig.mock.calls.at(-1)?.[0]).not.toHaveProperty('other')
      cleanup()
      saveHermesConfig.mockClear()
    }
  })

  it('sends a later revert instead of diffing it away against the stale page-load baseline', async () => {
    getHermesConfigRecord.mockResolvedValue({ checkpoints: { enabled: false }, other: 'untouched' })

    vi.useFakeTimers({ shouldAdvanceTime: true })

    try {
      renderConfigSettings()

      const toggle = await screen.findByRole('switch')

      // Edit: flip checkpoints.enabled on, let the debounced autosave fire.
      toggle.click()
      await vi.advanceTimersByTimeAsync(700)

      await vi.waitFor(() => expect(saveHermesConfig).toHaveBeenCalledTimes(1))
      expect(saveHermesConfig.mock.calls[0][0]).toEqual({ checkpoints: { enabled: true } })

      // Revert: flip it back to its original value and let autosave fire again.
      toggle.click()
      await vi.advanceTimersByTimeAsync(700)

      await vi.waitFor(() => expect(saveHermesConfig).toHaveBeenCalledTimes(2))
      // Must still explicitly send the reverted value — diffing against the
      // never-advanced page-load baseline would produce an empty patch here
      // (the field is back to its original value) and leave disk stuck at
      // `enabled: true` from the first save.
      expect(saveHermesConfig.mock.calls[1][0]).toEqual({ checkpoints: { enabled: false } })
    } finally {
      vi.useRealTimers()
    }
  })

  it('threads the "Applies to" request scope into both the config read and the autosave write', async () => {
    // #118432: the request scope is the concrete profile the page displays
    // (see settings-scope.test.ts). The page must carry it into the read AND
    // the write — a read scoped to B with a write that falls back to the
    // ambient (launch) profile is exactly the silent cross-profile write.
    scopeProfileMock.set('nash')
    getHermesConfigRecord.mockResolvedValue({ checkpoints: { enabled: false } })

    vi.useFakeTimers({ shouldAdvanceTime: true })

    try {
      renderConfigSettings()

      await vi.waitFor(() => expect(getHermesConfigRecord).toHaveBeenCalledWith(
        expect.objectContaining({ profile: 'nash' })
      ))

      ;(await screen.findByRole('switch')).click()
      await vi.advanceTimersByTimeAsync(700)

      await vi.waitFor(() => expect(saveHermesConfig).toHaveBeenCalledWith(
        { checkpoints: { enabled: true } },
        'nash'
      ))
    } finally {
      vi.useRealTimers()
    }
  })
})
