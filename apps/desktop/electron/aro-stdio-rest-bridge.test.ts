import { describe, expect, it, vi } from 'vitest'

import { handleAroStdioApiRequest, isAroDirectStdioMode } from './aro-stdio-rest-bridge'
import type { AroRuntimeSupervisor } from './aro-runtime-supervisor'

function createMockSupervisor(overrides?: Partial<AroRuntimeSupervisor>): AroRuntimeSupervisor {
  return {
    start: vi.fn(),
    stop: vi.fn(),
    stopAll: vi.fn(),
    restart: vi.fn(),
    request: vi.fn().mockResolvedValue({ success: true }),
    respondToServerRequest: vi.fn().mockReturnValue(true),
    getDiagnostics: vi.fn().mockReturnValue({
      state: 'ready',
      transport: 'direct-stdio',
      preferredLocalTransport: 'direct-stdio',
      profile: 'default',
      pid: 1234,
      startedAt: Date.now(),
      replayEpoch: null,
      restartCount: 0,
      maxAutoRestarts: 3,
      lastError: null,
      lastExitCode: null,
      lastExitSignal: null,
      recentStderr: [],
      capabilities: { protocol: 'aro-direct-stdio-jsonrpc-v1', tools: true, sessions: true, approvals: true, streaming: true, persistence: true, remoteGatewaysOptional: true, messagingGatewaysOptional: true }
    }),
    getActivePids: vi.fn().mockReturnValue([1234]),
    getTransportMode: vi.fn().mockReturnValue('direct-stdio'),
    setTransportMode: vi.fn().mockReturnValue('direct-stdio'),
    onEvent: vi.fn().mockReturnValue(() => {}),
    onServerRequest: vi.fn().mockReturnValue(() => {}),
    onStatusChange: vi.fn().mockReturnValue(() => {}),
    ...overrides
  } as unknown as AroRuntimeSupervisor
}

describe('Aro Stdio REST Bridge', () => {
  it('detects direct-stdio mode correctly', () => {
    const supervisor = createMockSupervisor({ getTransportMode: () => 'direct-stdio' })
    expect(isAroDirectStdioMode(supervisor)).toBe(true)

    const serveSupervisor = createMockSupervisor({ getTransportMode: () => 'hermes-serve' })
    expect(isAroDirectStdioMode(serveSupervisor)).toBe(false)
  })

  it('translates /api/status into diagnostics status', async () => {
    const supervisor = createMockSupervisor()
    const res = await handleAroStdioApiRequest({ path: '/api/status' }, supervisor)

    expect(res).toMatchObject({
      status: 'ok',
      mode: 'direct-stdio',
      ready: true
    })
  })

  it('translates /api/config GET and POST to config.get and config.set', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation((method, params) => {
        if (method === 'config.get') return Promise.resolve({ model: 'anthropic/claude-3-5-sonnet' })
        if (method === 'config.set') return Promise.resolve({ ok: true, key: params.key })
        return Promise.reject(new Error(`unexpected method ${method}`))
      })
    })

    const getRes = await handleAroStdioApiRequest({ path: '/api/config', method: 'GET' }, supervisor)
    expect(getRes).toEqual({ model: 'anthropic/claude-3-5-sonnet' })
    expect(supervisor.request).toHaveBeenCalledWith('config.get', {}, { profile: 'default' })

    const postRes = await handleAroStdioApiRequest(
      { path: '/api/config', method: 'POST', body: { key: 'temperature', value: 0.7 } },
      supervisor
    )
    expect(postRes).toEqual({ ok: true, key: 'temperature' })
    expect(supervisor.request).toHaveBeenCalledWith(
      'config.set',
      { key: 'temperature', value: 0.7 },
      { profile: 'default' }
    )
  })

  it('translates /api/sessions list, history, resume, and delete', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation((method, params) => {
        if (method === 'session.list') return Promise.resolve({ sessions: [{ id: 's-1' }] })
        if (method === 'session.history') return Promise.resolve({ session_id: params.session_id, messages: [] })
        if (method === 'session.resume') return Promise.resolve({ session_id: params.session_id, resumed: true })
        if (method === 'session.delete') return Promise.resolve({ deleted: true })
        return Promise.reject(new Error(`unexpected method ${method}`))
      })
    })

    const listRes = await handleAroStdioApiRequest({ path: '/api/sessions?limit=20', method: 'GET' }, supervisor)
    expect(listRes).toEqual({ sessions: [{ id: 's-1' }] })
    expect(supervisor.request).toHaveBeenCalledWith('session.list', { limit: 20 }, { profile: 'default' })

    const historyRes = await handleAroStdioApiRequest({ path: '/api/sessions/s-1', method: 'GET' }, supervisor)
    expect(historyRes).toEqual({ session_id: 's-1', messages: [] })
    expect(supervisor.request).toHaveBeenCalledWith('session.history', { session_id: 's-1' }, { profile: 'default' })

    const resumeRes = await handleAroStdioApiRequest({ path: '/api/sessions/s-1/resume', method: 'POST' }, supervisor)
    expect(resumeRes).toEqual({ session_id: 's-1', resumed: true })
    expect(supervisor.request).toHaveBeenCalledWith('session.resume', { session_id: 's-1' }, { profile: 'default' })

    const deleteRes = await handleAroStdioApiRequest({ path: '/api/sessions/s-1', method: 'DELETE' }, supervisor)
    expect(deleteRes).toEqual({ deleted: true })
    expect(supervisor.request).toHaveBeenCalledWith('session.delete', { session_id: 's-1' }, { profile: 'default' })
  })

  it('translates /api/models and /api/tools', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation((method) => {
        if (method === 'models.list') return Promise.resolve({ models: ['claude-3-5-sonnet', 'gpt-4o'] })
        if (method === 'tools.list') return Promise.resolve({ tools: ['terminal', 'read_file'] })
        return Promise.reject(new Error(`unexpected method ${method}`))
      })
    })

    const modelsRes = await handleAroStdioApiRequest({ path: '/api/models', method: 'GET' }, supervisor)
    expect(modelsRes).toEqual({ models: ['claude-3-5-sonnet', 'gpt-4o'] })

    const toolsRes = await handleAroStdioApiRequest({ path: '/api/tools', method: 'GET' }, supervisor)
    expect(toolsRes).toEqual({ tools: ['terminal', 'read_file'] })
  })
})
