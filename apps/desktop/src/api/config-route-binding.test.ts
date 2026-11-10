import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  getHermesConfigRecord,
  peekConfigReadOrigin,
  saveHermesConfig,
  setApiRequestConnection,
  setApiRequestProfile
} from '@/hermes'

describe('config read/write route binding', () => {
  let api: ReturnType<typeof vi.fn>

  beforeEach(() => {
    api = vi.fn(async (request: { method?: string }) =>
      request.method === 'PUT' ? { ok: true } : { model: 'from-read' }
    )
    Object.defineProperty(window, 'hermesDesktop', {
      configurable: true,
      value: { api }
    })
    setApiRequestConnection(null)
    setApiRequestProfile(null)
  })

  afterEach(() => {
    setApiRequestConnection(null)
    setApiRequestProfile(null)
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'hermesDesktop')
  })

  it('attaches field preconditions to exactly the same scoped config PUT', async () => {
    setApiRequestConnection('connection-a')
    setApiRequestProfile('worker')

    await saveHermesConfig(
      { checkpoints: { enabled: true } },
      'worker',
      {
        expectedFields: [
          { path: ['checkpoints', 'enabled'], present: true, value: false }
        ]
      }
    )

    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: 'connection-a',
        method: 'PUT',
        path: '/api/config',
        profile: 'worker',
        body: {
          config: { checkpoints: { enabled: true } },
          expected_fields: [
            { path: ['checkpoints', 'enabled'], present: true, value: false }
          ]
        }
      })
    )
  })

  it('preserves the legacy API body when no precondition is requested', async () => {
    await saveHermesConfig({ checkpoints: { enabled: true } })
    expect(api).toHaveBeenCalledWith(expect.objectContaining({
      body: { config: { checkpoints: { enabled: true } } }
    }))
  })

  it('config record read from A cannot be written to B after primary changes', async () => {
    setApiRequestConnection('connection-a')
    setApiRequestProfile('default')

    const record = await getHermesConfigRecord()

    expect(peekConfigReadOrigin(record)).toEqual({ connectionId: 'connection-a', profile: 'default' })
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({ connectionId: 'connection-a', path: '/api/config', profile: 'default' })
    )

    setApiRequestConnection('connection-b')
    await saveHermesConfig(record)

    const puts = api.mock.calls.filter(call => call[0].method === 'PUT')

    expect(puts).toHaveLength(1)
    expect(puts[0][0]).toEqual(
      expect.objectContaining({
        connectionId: 'connection-a',
        method: 'PUT',
        path: '/api/config',
        profile: 'default'
      })
    )
    expect(puts.filter(call => call[0].connectionId === 'connection-b')).toHaveLength(0)
  })
})
