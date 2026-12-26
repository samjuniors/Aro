import { describe, expect, it, vi } from 'vitest'

import type { AroRuntimeSupervisor } from './aro-runtime-supervisor'
import { handleAroStdioApiRequest, isAroDirectStdioMode } from './aro-stdio-rest-bridge'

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
      capabilities: {
        protocol: 'aro-direct-stdio-jsonrpc-v1',
        tools: true,
        sessions: true,
        approvals: true,
        streaming: true,
        persistence: true,
        remoteGatewaysOptional: true,
        messagingGatewaysOptional: true
      }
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

const restOk = (data: unknown) => ({ status: 200, content_type: 'application/json', text: JSON.stringify(data) })

describe('OLYQA Stdio REST Bridge', () => {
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

  it('adapts config.get(full) to the dashboard normalized config read contract', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        config: {
          model: { default: 'gpt-4o', provider: 'openai', context_length: 32000 },
          display: { skin: 'aro' }
        }
      })
    })

    await expect(
      handleAroStdioApiRequest({ path: '/api/config', method: 'GET', profile: 'demo' }, supervisor)
    ).resolves.toEqual({ model: 'gpt-4o', model_context_length: 32000, display: { skin: 'aro' } })
    expect(supervisor.request).toHaveBeenCalledWith('config.get', { key: 'full' }, { profile: 'demo' })
  })

  it('serves config writes, raw/config defaults/schema and env through the in-process REST handlers', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue(restOk({ ok: true })) })

    for (const request of [
      { path: '/api/config', method: 'PUT', body: { config: {} } },
      { path: '/api/config?include_defaults=false', method: 'GET' },
      { path: '/api/config/defaults', method: 'GET' },
      { path: '/api/config/schema', method: 'GET' },
      { path: '/api/env', method: 'PUT', body: { key: 'OPENAI_API_KEY', value: 'secret' } }
    ]) {
      await expect(handleAroStdioApiRequest(request, supervisor)).resolves.toEqual({ ok: true })
      expect(supervisor.request).toHaveBeenLastCalledWith(
        'desktop.rest',
        expect.objectContaining({
          method: request.method,
          path: request.path,
          body: request.body
        }),
        { profile: 'default', timeoutMs: undefined }
      )
    }
  })

  it('keeps hermes-serve response semantics for desktop.rest: real HTTP errors, null and no HTML', async () => {
    const respond = (result: unknown) => createMockSupervisor({ request: vi.fn().mockResolvedValue(result) })

    const failure = await handleAroStdioApiRequest(
      { path: '/api/env', method: 'PUT' },
      respond({ status: 409, content_type: 'application/json', text: '{"detail":"conflict"}' })
    ).catch(e => e)

    expect(failure).toMatchObject({ statusCode: 409, message: '409: {"detail":"conflict"}' })
    await expect(
      handleAroStdioApiRequest(
        { path: '/api/env', method: 'DELETE' },
        respond({ status: 204, content_type: '', text: '' })
      )
    ).resolves.toBeNull()
    await expect(
      handleAroStdioApiRequest(
        { path: '/api/x' },
        respond({ status: 200, content_type: 'text/html', text: '<!doctype html>' })
      )
    ).rejects.toThrow(/returned HTML/)
    await expect(handleAroStdioApiRequest({ path: '/api/x' }, respond({ success: true }))).rejects.toThrow(
      /invalid response/
    )
  })

  it('sends multipart uploads to desktop.rest as base64 bytes', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue(restOk({ saved: true })) })
    await handleAroStdioApiRequest(
      {
        path: '/api/files/upload',
        method: 'POST',
        profile: 'work',
        upload: { filename: 'a.txt', contentType: 'text/plain', bytes: new TextEncoder().encode('hi') }
      },
      supervisor
    )
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.rest',
      expect.objectContaining({
        upload: { filename: 'a.txt', content_type: 'text/plain', bytes_b64: 'aGk=' }
      }),
      { profile: 'work', timeoutMs: undefined }
    )
  })

  it('rejects malformed config documents instead of masking read errors', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue({ config: null }) })
    await expect(handleAroStdioApiRequest({ path: '/api/config', method: 'GET' }, supervisor)).rejects.toThrow(
      /invalid config document/
    )
  })

  it('translates /api/sessions list, resume, and delete', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation((method, params) => {
        if (method === 'session.list') {
          return Promise.resolve({ sessions: [{ id: 's-1' }] })
        }

        if (method === 'session.resume') {
          return Promise.resolve({ session_id: params.session_id, resumed: true })
        }

        if (method === 'session.delete') {
          return Promise.resolve({ deleted: true })
        }

        return Promise.reject(new Error(`unexpected method ${method}`))
      })
    })

    const listRes = (await handleAroStdioApiRequest(
      { path: '/api/sessions?limit=20', method: 'GET' },
      supervisor
    )) as any
    expect(listRes.sessions.map((s: any) => [s.id, s.profile])).toEqual([['s-1', 'default']])
    expect(supervisor.request).toHaveBeenCalledWith(
      'session.list',
      { limit: 40, archived: 'exclude' },
      { profile: 'default' }
    )

    const resumeRes = await handleAroStdioApiRequest({ path: '/api/sessions/s-1/resume', method: 'POST' }, supervisor)
    expect(resumeRes).toEqual({ session_id: 's-1', resumed: true })
    expect(supervisor.request).toHaveBeenCalledWith('session.resume', { session_id: 's-1' }, { profile: 'default' })

    const deleteRes = await handleAroStdioApiRequest({ path: '/api/sessions/s-1', method: 'DELETE' }, supervisor)
    expect(deleteRes).toEqual({ deleted: true })
    expect(supervisor.request).toHaveBeenCalledWith('session.delete', { session_id: 's-1' }, { profile: 'default' })
  })

  it('keeps the project folder on listed sessions so the sidebar and composer can show it', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        sessions: [
          {
            id: 's-1',
            cwd: 'C:\\Users\\me\\Desktop\\HI',
            git_repo_root: 'C:\\Users\\me\\Desktop\\HI',
            git_branch: 'main'
          },
          { id: 's-2', cwd: '' }
        ]
      })
    })

    const res = (await handleAroStdioApiRequest({ path: '/api/sessions?limit=20', method: 'GET' }, supervisor)) as any
    expect(res.sessions[0]).toMatchObject({
      cwd: 'C:\\Users\\me\\Desktop\\HI',
      git_repo_root: 'C:\\Users\\me\\Desktop\\HI',
      git_branch: 'main'
    })
    expect(res.sessions[1]).not.toHaveProperty('cwd')
  })

  it('serves sidebar slices from the worker session list with REST filters applied', async () => {
    const rows = [
      { id: 'chat', title: 'Chat', preview: 'hi', started_at: 10, message_count: 2, source: 'desktop' },
      { id: 'empty', title: '', preview: '', started_at: 9, message_count: 0, source: 'desktop' },
      { id: 'job', title: 'Nightly', preview: '', started_at: 8, message_count: 3, source: 'cron' },
      { id: 'tg', title: 'TG', preview: '', started_at: 7, message_count: 1, source: 'telegram' }
    ]

    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue({ sessions: rows }) })

    const res = (await handleAroStdioApiRequest(
      {
        path: '/api/profiles/sessions/sidebar?recents_profile=default&recents_limit=2&recents_exclude=cron,telegram&messaging_exclude=desktop,cron',
        profile: 'default'
      },
      supervisor
    )) as any

    const ids = (slice: any) => slice.sessions.map((s: any) => s.id)
    expect(ids(res.recents)).toEqual(['chat'])
    expect(res.recents.profiles_truncated).toEqual({ default: false })
    expect(ids(res.cron)).toEqual(['job'])
    expect(ids(res.messaging)).toEqual(['tg'])

    const other = (await handleAroStdioApiRequest(
      { path: '/api/profiles/sessions?profile=work', profile: 'default' },
      supervisor
    )) as any
    expect(other.sessions).toEqual([])
    const listed = (await handleAroStdioApiRequest(
      { path: '/api/profiles/sessions?min_messages=1&exclude_sources=cron' },
      supervisor
    )) as any
    expect(listed.sessions.map((s: any) => s.id)).toEqual(['chat', 'tg'])

    await handleAroStdioApiRequest({ path: '/api/profiles/sessions?archived=only' }, supervisor)
    expect(supervisor.request).toHaveBeenLastCalledWith(
      'session.list',
      { limit: 100, archived: 'only' },
      { profile: 'default' }
    )
  })

  it('routes actual model.options RPC with documented query flags and profile', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ providers: [], model: 'x', provider: 'openai' })
    })

    const result = await handleAroStdioApiRequest(
      {
        path: '/api/model/options?refresh=1&include_unconfigured=true&explicit_only=1',
        profile: 'demo',
        timeoutMs: 45000
      },
      supervisor
    )

    expect(result).toEqual({ providers: [], model: 'x', provider: 'openai' })
    expect(supervisor.request).toHaveBeenCalledWith(
      'model.options',
      {
        refresh: true,
        include_unconfigured: true,
        explicit_only: true
      },
      { profile: 'demo', timeoutMs: 45000 }
    )
  })

  it('maps read-only model info from the registered config.get(provider) RPC', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ model: 'gpt-4o', provider: 'openai' })
    })
    await expect(handleAroStdioApiRequest({ path: '/api/model/info' }, supervisor)).resolves.toEqual({
      model: 'gpt-4o',
      provider: 'openai'
    })
    expect(supervisor.request).toHaveBeenCalledWith(
      'config.get',
      { key: 'provider' },
      {
        profile: 'default',
        timeoutMs: undefined
      }
    )
  })

  it('serves model assignments and metadata through the REST model API', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue(restOk({ ok: true })) })
    const body = { scope: 'main', provider: 'openai', model: 'gpt-4o' }
    await handleAroStdioApiRequest({ path: '/api/model/set', method: 'POST', body }, supervisor)
    expect(supervisor.request).toHaveBeenLastCalledWith(
      'desktop.rest',
      expect.objectContaining({ method: 'POST', path: '/api/model/set', body }),
      expect.anything()
    )
    await handleAroStdioApiRequest({ path: '/api/models', method: 'GET' }, supervisor)
    expect(supervisor.request).toHaveBeenLastCalledWith(
      'desktop.rest',
      expect.objectContaining({ method: 'GET', path: '/api/models' }),
      expect.anything()
    )
  })

  it('refuses malformed provider inventories instead of claiming no models are configured', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue({ providers: null }) })
    await expect(handleAroStdioApiRequest({ path: '/api/model/options' }, supervisor)).rejects.toThrow(
      /invalid provider inventory/
    )
  })

  it('lists full desktop skills through the profile-scoped dedicated RPC', async () => {
    const rows = [
      { name: 'example', category: 'tooling', description: 'Test', enabled: true, provenance: 'hub', usage: 1 }
    ]
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue({ skills: rows }) })
    await expect(handleAroStdioApiRequest({ path: '/api/skills', profile: 'demo' }, supervisor)).resolves.toEqual(rows)
    expect(supervisor.request).toHaveBeenCalledWith('desktop.skills.list', {}, { profile: 'demo' })
  })

  it('toggles skills and requires a confirmed result, not an optimistic success', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ ok: true, name: 'example', enabled: false })
    })
    await expect(
      handleAroStdioApiRequest(
        { path: '/api/skills/toggle', method: 'PUT', profile: 'alpha', body: { name: 'example', enabled: false } },
        supervisor
      )
    ).resolves.toEqual({ ok: true, name: 'example', enabled: false })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.toggle',
      { name: 'example', enabled: false },
      { profile: 'alpha' }
    )
  })

  it('rejects malformed skill toggles and mismatching state acknowledgements', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ ok: true, name: 'other', enabled: true })
    })
    await expect(
      handleAroStdioApiRequest(
        { path: '/api/skills/toggle', method: 'PUT', body: { name: '', enabled: true } },
        supervisor
      )
    ).rejects.toThrow(/requires a skill name/)
    expect(supervisor.request).not.toHaveBeenCalled()
    await expect(
      handleAroStdioApiRequest(
        { path: '/api/skills/toggle', method: 'PUT', body: { name: 'example', enabled: false } },
        supervisor
      )
    ).rejects.toThrow(/did not confirm/)
  })

  it('reads SKILL.md content from a profile-scoped Python RPC', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ name: 'hello', path: 'C:/skills/hello/SKILL.md', content: 'Hi' })
    })
    await expect(
      handleAroStdioApiRequest({ path: '/api/skills/content?name=hello', profile: 'dev' }, supervisor)
    ).resolves.toEqual({ name: 'hello', path: 'C:/skills/hello/SKILL.md', content: 'Hi' })
    expect(supervisor.request).toHaveBeenCalledWith('desktop.skills.content', { name: 'hello' }, { profile: 'dev' })
  })

  it('loads native optional skill catalog and sources without HTTP', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation(method => {
        if (method === 'desktop.skills.hub.official') {
          return Promise.resolve({ skills: [{ name: 'a', identifier: 'official/a', installed: false }] })
        }

        if (method === 'desktop.skills.hub.sources') {
          return Promise.resolve({
            sources: [{ id: 'github', label: 'GitHub' }],
            installed: {},
            index_available: false,
            featured: []
          })
        }

        return Promise.reject(new Error('unexpected ' + method))
      })
    })

    await expect(
      handleAroStdioApiRequest({ path: '/api/skills/hub/official', profile: 'alpha' }, supervisor)
    ).resolves.toMatchObject({ skills: [{ identifier: 'official/a' }] })
    await expect(
      handleAroStdioApiRequest({ path: '/api/skills/hub/sources', profile: 'alpha' }, supervisor)
    ).resolves.toMatchObject({ index_available: false, sources: [{ id: 'github' }] })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.official',
      {},
      { profile: 'alpha', timeoutMs: undefined }
    )
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.sources',
      {},
      { profile: 'alpha', timeoutMs: undefined }
    )
  })

  it('preserves Skills Hub query, source, limit, timeout and profile', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        results: [{ identifier: 'skills-sh/x', name: 'x' }],
        source_counts: { 'skills-sh': 1 },
        timed_out: [],
        installed: {}
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/search?q=code%20review&source=skills-sh&limit=250',
          profile: 'alpha',
          timeoutMs: 45000
        },
        supervisor
      )
    ).resolves.toMatchObject({ results: [{ identifier: 'skills-sh/x' }] })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.search',
      {
        query: 'code review',
        source: 'skills-sh',
        limit: 50
      },
      { profile: 'alpha', timeoutMs: 45000 }
    )
  })

  it('routes preview and security scan as read-only RPCs without installing', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation((method, params) => {
        if (method === 'desktop.skills.hub.preview') {
          return Promise.resolve({
            identifier: params.identifier,
            skill_md: '# Hello',
            files: ['SKILL.md']
          })
        }

        if (method === 'desktop.skills.hub.scan') {
          return Promise.resolve({
            identifier: params.identifier,
            findings: [],
            policy: 'ask',
            verdict: 'review'
          })
        }

        throw new Error('unknown method')
      })
    })

    await expect(
      handleAroStdioApiRequest({ path: '/api/skills/hub/preview?identifier=official%2Fhello' }, supervisor)
    ).resolves.toMatchObject({ skill_md: '# Hello' })
    await expect(
      handleAroStdioApiRequest({ path: '/api/skills/hub/scan?identifier=official%2Fhello' }, supervisor)
    ).resolves.toMatchObject({ policy: 'ask' })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.scan',
      { identifier: 'official/hello' },
      { profile: 'default', timeoutMs: undefined }
    )
  })

  it('blocks malformed preview, scan and absent identifiers before reporting false success', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ identifier: 'wrong', policy: 'allow', findings: [] })
    })
    await expect(handleAroStdioApiRequest({ path: '/api/skills/hub/scan' }, supervisor)).rejects.toThrow(
      /identifier is required/
    )
    expect(supervisor.request).not.toHaveBeenCalled()
    await expect(
      handleAroStdioApiRequest({ path: '/api/skills/hub/scan?identifier=official%2Fhello' }, supervisor)
    ).rejects.toThrow(/Invalid native skills security scan/)
  })

  it('starts a tracked native install and polls its real background status', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation((rpc, params) => {
        if (rpc === 'desktop.skills.hub.install') {
          return Promise.resolve({ ok: true, name: 'aro-skills-install-0123456789abcdefabcd', pid: null })
        }

        if (rpc === 'desktop.skills.hub.action_status') {
          return Promise.resolve({
            name: params.name,
            running: false,
            exit_code: 0,
            pid: null,
            lines: ['Scan allowed', 'Installed and recorded']
          })
        }

        throw new Error('unexpected RPC ' + rpc)
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/install',
          method: 'POST',
          profile: 'researcher',
          body: { identifier: 'official/research/web-research' }
        },
        supervisor
      )
    ).resolves.toMatchObject({ name: 'aro-skills-install-0123456789abcdefabcd' })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.install',
      { identifier: 'official/research/web-research' },
      { profile: 'researcher', timeoutMs: undefined }
    )
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/aro-skills-install-0123456789abcdefabcd/status?lines=50',
          method: 'GET',
          profile: 'researcher'
        },
        supervisor
      )
    ).resolves.toMatchObject({ running: false, exit_code: 0 })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.action_status',
      { name: 'aro-skills-install-0123456789abcdefabcd', lines: 50 },
      { profile: 'researcher', timeoutMs: undefined }
    )
  })

  it('fails closed on invalid install identifiers, fake success and missing job status', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ ok: true, name: 'not-a-job' })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/install',
          method: 'POST',
          body: { identifier: 'short' }
        },
        supervisor
      )
    ).rejects.toThrow(/requires a full identifier/)
    expect(supervisor.request).not.toHaveBeenCalled()
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/install',
          method: 'POST',
          body: { identifier: 'official/x' }
        },
        supervisor
      )
    ).rejects.toThrow(/valid tracked action/)
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/arbitrary/status',
          method: 'GET'
        },
        supervisor
      )
    ).rejects.toThrow(/desktop.rest returned an invalid response/)
    expect(supervisor.request).not.toHaveBeenCalledWith(
      'desktop.skills.hub.action_status',
      expect.anything(),
      expect.anything()
    )
  })

  it('rejects status success without a terminal exit code', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        name: 'aro-skills-install-0123456789abcdefabcd',
        running: false,
        exit_code: null,
        lines: []
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/aro-skills-install-0123456789abcdefabcd/status'
        },
        supervisor
      )
    ).rejects.toThrow(/invalid action status/)
  })

  it('sends queued cancel to the owning profile and requires an explicit acknowledgment', async () => {
    const name = 'aro-skills-install-0123456789abcdefabcd'

    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        ok: true,
        canceled: true,
        name
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/' + name + '/cancel',
          method: 'POST',
          profile: 'researcher'
        },
        supervisor
      )
    ).resolves.toMatchObject({ ok: true, canceled: true })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.cancel',
      { name },
      { profile: 'researcher', timeoutMs: undefined }
    )
  })

  it('rejects forged cancel acknowledgments; other actions are the dashboard REST ones', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        ok: true,
        canceled: true,
        name: 'wrong-job'
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/arbitrary/cancel',
          method: 'POST'
        },
        supervisor
      )
    ).rejects.toThrow(/invalid response/)
    expect(supervisor.request).toHaveBeenLastCalledWith(
      'desktop.rest',
      expect.objectContaining({ path: '/api/actions/arbitrary/cancel' }),
      expect.anything()
    )
    expect(supervisor.request).not.toHaveBeenCalledWith(
      'desktop.skills.hub.cancel',
      expect.anything(),
      expect.anything()
    )
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/aro-skills-install-0123456789abcdefabcd/cancel',
          method: 'POST'
        },
        supervisor
      )
    ).rejects.toThrow(/invalid cancel acknowledgment/)
  })

  it('preserves profile and scope for safe update/uninstall review', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        token: 'one-time-plan',
        kind: 'uninstall',
        name: 'reviewer',
        identifier: 'official/dev/reviewer',
        source: 'official',
        install_path: 'dev/reviewer',
        current_hash: 'sha256:1234567890',
        local_edits: false,
        backup_retained: true,
        requires_confirmation: true,
        expires_at: 9999999999
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/mutation/plan?kind=uninstall&name=reviewer',
          method: 'GET',
          profile: 'researcher',
          timeoutMs: 32000
        },
        supervisor
      )
    ).resolves.toMatchObject({
      kind: 'uninstall',
      name: 'reviewer',
      token: 'one-time-plan'
    })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.mutation_plan',
      { kind: 'uninstall', name: 'reviewer' },
      { profile: 'researcher', timeoutMs: 32000 }
    )
  })

  it('commits only a confirmed one-time plan and polls the right mutation action', async () => {
    const name = 'aro-skills-update-0123456789abcdefabcd'

    const supervisor = createMockSupervisor({
      request: vi.fn().mockImplementation((rpc, params) => {
        if (rpc === 'desktop.skills.hub.mutation_commit') {
          return Promise.resolve({ ok: true, name, pid: null })
        }

        if (rpc === 'desktop.skills.hub.action_status') {
          return Promise.resolve({ name: params.name, running: false, exit_code: 0, pid: null, lines: ['Verified'] })
        }

        if (rpc === 'desktop.skills.hub.cancel') {
          return Promise.resolve({ ok: false, canceled: false, reason: 'Already started' })
        }

        throw new Error('Unexpected mutation RPC')
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/mutation/commit',
          method: 'POST',
          profile: 'researcher',
          body: { token: 'abc-token', confirmed: true }
        },
        supervisor
      )
    ).resolves.toMatchObject({ ok: true, name })
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.skills.hub.mutation_commit',
      { token: 'abc-token', confirmed: true },
      { profile: 'researcher', timeoutMs: undefined }
    )
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/' + name + '/status',
          method: 'GET',
          profile: 'researcher'
        },
        supervisor
      )
    ).resolves.toMatchObject({ running: false, exit_code: 0 })
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/actions/' + name + '/cancel',
          method: 'POST',
          profile: 'researcher'
        },
        supervisor
      )
    ).resolves.toMatchObject({ ok: false, canceled: false })
  })

  it('fails closed for invalid preflight, missing confirmation and forged mutation result', async () => {
    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({
        ok: true,
        name: 'not-a-tracked-mutation'
      })
    })

    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/mutation/plan?kind=delete&name=reviewer'
        },
        supervisor
      )
    ).rejects.toThrow(/requires a supported operation/)
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/mutation/commit',
          method: 'POST',
          body: { token: 'abc', confirmed: false }
        },
        supervisor
      )
    ).rejects.toThrow(/requires an approved plan token/)
    expect(supervisor.request).not.toHaveBeenCalled()
    await expect(
      handleAroStdioApiRequest(
        {
          path: '/api/skills/hub/mutation/commit',
          method: 'POST',
          body: { token: 'abc', confirmed: true }
        },
        supervisor
      )
    ).rejects.toThrow(/valid tracked action/)
  })

  it('rejects unimplemented hub mutations before executing any Python mutation', async () => {
    const supervisor = createMockSupervisor()

    for (const request of [
      { path: '/api/skills/hub/uninstall', method: 'POST', body: { name: 'example' } },
      { path: '/api/skills/hub/update', method: 'POST', body: {} }
    ]) {
      await expect(handleAroStdioApiRequest(request, supervisor)).rejects.toThrow(/plan\/commit protocol/)
    }

    expect(supervisor.request).not.toHaveBeenCalled()
  })

  it('lists cron jobs through the dashboard REST handler, in the REST shape', async () => {
    const job = { id: 'j1', name: 'Nightly', schedule: { kind: 'cron', expr: '0 3 * * *' } }

    const supervisor = createMockSupervisor({
      request: vi.fn().mockResolvedValue({ status: 200, content_type: 'application/json', text: JSON.stringify([job]) })
    })

    await expect(handleAroStdioApiRequest({ path: '/api/cron/jobs', method: 'GET' }, supervisor)).resolves.toEqual([
      job
    ])
    expect(supervisor.request).toHaveBeenCalledWith(
      'desktop.rest',
      expect.objectContaining({ method: 'GET', path: '/api/cron/jobs' }),
      expect.objectContaining({ profile: 'default' })
    )
  })

  it('rejects non-API and mutable status routes with actionable errors', async () => {
    const supervisor = createMockSupervisor()

    for (const request of [
      { path: 'https://example.com/api/status', method: 'GET' },
      { path: '/api/status#frag', method: 'GET' },
      { path: '/api/status', method: 'POST' }
    ]) {
      await expect(handleAroStdioApiRequest(request, supervisor)).rejects.toThrow(/does not support/)
    }

    expect(supervisor.request).not.toHaveBeenCalled()
  })

  it('propagates real stdio RPC failures instead of masking them as successful responses', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockRejectedValue(new Error('worker crashed')) })
    await expect(handleAroStdioApiRequest({ path: '/api/skills', method: 'GET' }, supervisor)).rejects.toThrow(
      'worker crashed'
    )
  })

  it('uses profiles.create rather than profiles.configure for new profiles', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue({ name: 'dev', ok: true }) })
    await expect(
      handleAroStdioApiRequest({ path: '/api/profiles', method: 'POST', body: { name: 'dev' } }, supervisor)
    ).resolves.toEqual({ name: 'dev', ok: true })
    expect(supervisor.request).toHaveBeenCalledWith('profiles.create', { name: 'dev' }, { profile: 'default' })
  })

  it('reads toolsets through an existing registered method and checks its result shape', async () => {
    const supervisor = createMockSupervisor({ request: vi.fn().mockResolvedValue({ toolsets: [{ name: 'browser' }] }) })
    await expect(handleAroStdioApiRequest({ path: '/api/tools/toolsets' }, supervisor)).resolves.toEqual([
      { name: 'browser' }
    ])
    expect(supervisor.request).toHaveBeenCalledWith('tools.list', {}, { profile: 'default' })
  })
})
