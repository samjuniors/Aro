vi.mock('@/store/profile', async (): Promise<object> => {
  const { atom } = await import('nanostores')

  return {
    $activeGatewayProfile: atom<string>('default'),
    $profiles: atom<Array<{ name: string; is_default?: boolean }>>([]),
    normalizeProfileKey: (profile: string | null): string => profile || 'default'
  }
})
vi.mock('@/store/session', async (): Promise<object> => {
  const { atom } = await import('nanostores')

  return { $connection: atom(null), $defaultReasoningEffort: atom<string>('') }
})

import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '@/i18n'
import { queryClient } from '@/lib/query-client'
import { localModelsKey, localModelsOwner, watchLocalRuntimeJobs } from '@/store/local-runtime-jobs'
import type { LocalCatalogModel, LocalModelsStatus, LocalRuntimeJob } from '@/types/hermes'

import { OnboardingLocalSetup } from './local-setup'

// Mock the API layer — the pane's contract is what it RENDERS from these
// payloads, not transport.
vi.mock('@/hermes', () => ({
  activateLocalModel: vi.fn(),
  deleteLocalModel: vi.fn(),
  downloadBrowsedModel: vi.fn(),
  downloadLocalModel: vi.fn(),
  ejectLocalModel: vi.fn(),
  getLocalCatalog: vi.fn(),
  getLocalHardware: vi.fn(),
  getLocalModelsJobs: vi.fn(),
  getLocalModelsStatus: vi.fn(),
  getLocalRuntimeJob: vi.fn(),
  // The page imports the profile store (settings-scope chip), whose module
  // body subscribes $activeGatewayProfile → setApiRequestProfile at load.
  getProfiles: vi.fn(async () => ({ profiles: [] })),
  installLocalRuntime: vi.fn(),
  listHFRepoFiles: vi.fn(),
  pauseLocalDownload: vi.fn(),
  quickstartLocalModels: vi.fn(),
  resumeLocalDownload: vi.fn(),
  searchHFModels: vi.fn(),
  setApiRequestProfile: vi.fn(),
  sideloadLocalModel: vi.fn()
}))

import * as hermes from '@/hermes'

const mocked = vi.mocked(hermes)

const BASE_STATUS: LocalModelsStatus = {
  enabled: true,
  tag: 'b10290',
  configured_tag: 'b10290',
  update_available: false,
  runtime_installed: false,
  runtime_backend: null,
  server_running: false,
  server_base_url: null,
  active_model_id: null,
  loaded_models: {},
  models: [],
  models_dir: 'C:/somewhere/models'
}

const MODEL: LocalCatalogModel = {
  id: 'Qwen3.6-27B-UD-Q4_K_XL',
  display_name: 'Qwen3.6 27B',
  description: '',
  size_bytes: 17.6 * 2 ** 30,
  size_label: '17.6 GB',
  native_context: 262144,
  native_context_label: '256K',
  recommended: true,
  downloaded: false,
  mtp: false,
  fits: true,
  fit_summary: '',
  start_window: 262144,
  start_window_label: '256K',
  spilled: false
}

const JOB: LocalRuntimeJob = {
  done_bytes: 0,
  detail: '',
  error: null,
  job_id: 'stale-done',
  kind: 'quickstart',
  model_id: MODEL.id,
  phase: 'done',
  status: 'done',
  target: MODEL.display_name,
  total_bytes: null
}

const setJobs = (jobs: LocalRuntimeJob[]) => queryClient.setQueryData(localModelsKey(localModelsOwner(), 'jobs'), jobs)

function renderSetup() {
  const props = { onBack: vi.fn(), onFinish: vi.fn(), onOpenSettings: vi.fn() }
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <OnboardingLocalSetup {...props} />
      </I18nProvider>
    </QueryClientProvider>
  )

  return props
}

beforeEach((): void => {
  queryClient.clear()
  queryClient.setDefaultOptions({ queries: { ...queryClient.getDefaultOptions().queries, retry: false } })
  mocked.getLocalModelsStatus.mockResolvedValue(BASE_STATUS)
  mocked.getLocalCatalog.mockResolvedValue({ models: [MODEL] })
  mocked.getLocalModelsJobs.mockImplementation(async () => ({
    jobs: [...(queryClient.getQueryData<readonly LocalRuntimeJob[]>(localModelsKey(localModelsOwner(), 'jobs')) ?? [])]
  }))
  setJobs([])
})

afterEach(async () => {
  cleanup()
  queryClient.clear()
  mocked.getLocalModelsJobs.mockResolvedValue({ jobs: [] })
  await act(async () => {
    watchLocalRuntimeJobs()
  })
  vi.clearAllMocks()
  setJobs([])
})

describe('onboarding local setup', () => {
  it('runs the one-click setup in place and finishes onboarding only when a quickstart it saw running is done', async () => {
    setJobs([JOB])
    const props = renderSetup()

    await screen.findByText(MODEL.display_name)
    expect(props.onFinish).not.toHaveBeenCalled()
    expect(props.onOpenSettings).not.toHaveBeenCalled()

    const running: LocalRuntimeJob = { ...JOB, job_id: 'live', phase: 'downloading', status: 'running' }
    await act(async () => {
      setJobs([JOB, running])
      await new Promise<void>(resolve => setTimeout(resolve, 0))
    })
    await act(async () => {
      setJobs([JOB, { ...running, phase: 'done', status: 'done' }])
    })
    await waitFor(() => expect(props.onFinish).toHaveBeenCalledTimes(1))
    expect(window.location.hash).toBe('#/')
  })

  it('hands a machine that already has a model to the full settings pane', async () => {
    mocked.getLocalModelsStatus.mockResolvedValue({
      ...BASE_STATUS,
      runtime_installed: true,
      models: [{ id: MODEL.id } as LocalModelsStatus['models'][number]]
    })
    const props = renderSetup()

    await waitFor(() => expect(props.onOpenSettings).toHaveBeenCalledTimes(1))
    expect(props.onFinish).not.toHaveBeenCalled()
  })
})
