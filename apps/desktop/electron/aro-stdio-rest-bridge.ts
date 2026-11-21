/**
 * aro-stdio-rest-bridge.ts — Aro Desktop direct stdio REST-to-JSON-RPC bridge.
 *
 * Translates renderer REST requests (`hermes:api`) to direct-stdio JSON-RPC
 * worker requests (`AroRuntimeSupervisor.request()`), eliminating the need for
 * an HTTP server, WebSocket port binding, or `hermes serve` process during
 * native desktop execution.
 */

import type { AroRuntimeSupervisor } from './aro-runtime-supervisor'

export interface RestApiRequest {
  method?: string
  path: string
  body?: unknown
  profile?: string
  timeoutMs?: number
  connectionId?: string
  priority?: string
  passive?: boolean
}

export interface RestApiResponse {
  status?: number
  data?: unknown
  [key: string]: unknown
}

/** Unsupported REST contracts must fail explicitly, never report fake success. */
export class AroStdioUnsupportedRouteError extends Error {
  readonly code = 'ARO_STDIO_UNSUPPORTED_ROUTE'

  constructor(method: string, path: string, detail = 'No verified native JSON-RPC contract exists for this request.') {
    super(`Aro direct-stdio does not support ${method} ${path}: ${detail}`)
    this.name = 'AroStdioUnsupportedRouteError'
  }
}

export function isAroDirectStdioMode(supervisor: AroRuntimeSupervisor): boolean {
  return supervisor.getTransportMode() === 'direct-stdio'
}

export async function handleAroStdioApiRequest(
  request: RestApiRequest,
  supervisor: AroRuntimeSupervisor
): Promise<unknown> {
  const method = String(request.method || 'GET').toUpperCase()
  const rawPath = String(request.path || '').trim()
  // Do not reinterpret full URLs, fragments or non-API paths as local agent RPCs.
  if (!rawPath.startsWith('/api/') || rawPath.includes('#')) {
    throw new AroStdioUnsupportedRouteError(method, rawPath || '(empty)', 'Expected a relative /api/ path.')
  }
  const url = new URL(rawPath, 'http://localhost')
  const pathname = url.pathname
  const profile = request.profile || 'default'
  const body = (request.body && typeof request.body === 'object' ? request.body : {}) as Record<string, unknown>

  // 1. System & Liveness Status
  if (pathname === '/api/status' || pathname === '/api/system') {
    if (method !== 'GET') throw new AroStdioUnsupportedRouteError(method, rawPath)
    const diag = supervisor.getDiagnostics(profile)
    return {
      status: diag.state === 'ready' ? 'ok' : 'degraded',
      mode: 'direct-stdio',
      transport: 'aro-direct-stdio',
      profile,
      ready: diag.state === 'ready',
      version: '1.0.0-beta.2',
      diagnostics: diag
    }
  }

  // 2. Direct config.get(key=full) exposes the merged config document.
  // The dashboard's GET /api/config normalizes model.default to a string and
  // provides model_context_length; leaving a dict here breaks Settings forms.
  // Only the read path is safe to adapt: REST PUT config is a full-document,
  // optimistic-concurrency write, whereas stdio config.set only changes keyed
  // TUI settings. Those mutations must remain unsupported until parity exists.
  if (pathname === '/api/config' && method === 'GET' &&
      url.searchParams.get('include_defaults') !== 'false') {
    const result = await supervisor.request<{ config?: Record<string, unknown> }>(
      'config.get', { key: 'full' }, { profile }
    )
    if (!result?.config || Array.isArray(result.config) || typeof result.config !== 'object') {
      throw new Error('Aro config.get(full) returned an invalid config document')
    }
    const cfg = { ...result.config }
    const model = cfg.model
    if (model && typeof model === 'object' && !Array.isArray(model)) {
      const details = model as Record<string, unknown>
      cfg.model = details.default ?? details.name ?? ''
      cfg.model_context_length = Number.isInteger(details.context_length) ? details.context_length : 0
    } else {
      cfg.model_context_length = 0
    }
    return cfg
  }
  if (pathname === '/api/config' || pathname.startsWith('/api/config/') ||
      pathname === '/api/env' || pathname.startsWith('/api/env/')) {
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Full REST configuration writes/schema, raw-config reads and env credential operations need a dedicated native adapter.')
  }

  // 3. Sessions (`/api/sessions`)
  if (pathname === '/api/sessions') {
    if (method === 'GET') {
      const limit = Number(url.searchParams.get('limit')) || 50
      return await supervisor.request('session.list', { limit }, { profile })
    }
    if (method === 'POST') {
      return await supervisor.request('session.create', body, { profile })
    }
  }

  const sessionMatch = pathname.match(/^\/api\/sessions\/([^/]+)(?:\/(.*))?$/)
  if (sessionMatch) {
    const sessionId = decodeURIComponent(sessionMatch[1])
    const subRoute = sessionMatch[2]

    if (!subRoute) {
      if (method === 'GET') {
        return await supervisor.request('session.history', { session_id: sessionId }, { profile })
      }
      if (method === 'DELETE') {
        return await supervisor.request('session.delete', { session_id: sessionId }, { profile })
      }
    } else if (subRoute === 'resume' && method === 'POST') {
      return await supervisor.request('session.resume', { session_id: sessionId, ...body }, { profile })
    } else if (subRoute === 'messages' && method === 'GET') {
      return await supervisor.request('session.history', { session_id: sessionId }, { profile })
    }
  }

  // 4. Profiles (`/api/profiles`)
  if (pathname === '/api/profiles') {
    if (method === 'GET') {
      return await supervisor.request('profiles.list', {}, { profile })
    }
    if (method === 'POST') {
      return await supervisor.request('profiles.create', body, { profile })
    }
  }

  // 5. The real Python model.options RPC uses the same inventory payload
  // builder as the REST endpoint. Preserve query flags and the selected profile.
  if (pathname === '/api/model/options' && method === 'GET') {
    const flag = (key: string) => ['1', 'true'].includes((url.searchParams.get(key) || '').toLowerCase())
    const result = await supervisor.request<{ providers?: unknown[] }>('model.options', {
      refresh: flag('refresh'),
      include_unconfigured: flag('include_unconfigured'),
      explicit_only: flag('explicit_only')
    }, { profile, timeoutMs: request.timeoutMs })
    if (!result || !Array.isArray(result.providers)) {
      throw new Error('Aro model.options returned an invalid provider inventory')
    }
    return result
  }

  // model/info's context/capability probing is not available as one RPC;
  // the keyed provider getter supplies the truthful active model/provider pair.
  // Optional context metadata must not be fabricated.
  if (pathname === '/api/model/info' && method === 'GET') {
    const result = await supervisor.request<{ model?: unknown; provider?: unknown }>(
      'config.get', { key: 'provider' }, { profile, timeoutMs: request.timeoutMs }
    )
    if (!result || typeof result.model !== 'string' || typeof result.provider !== 'string') {
      throw new Error('Aro config.get(provider) returned invalid model info')
    }
    return { model: result.model, provider: result.provider }
  }

  // Model mutations, auxiliary assignments and managed metadata require the
  // full provider routing and confirmation logic of the REST model API.
  if (pathname === '/api/models' || pathname.startsWith('/api/models/') ||
      pathname === '/api/model' || pathname.startsWith('/api/model/')) {
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Model REST mutation/metadata parity is not implemented.')
  }

  // 6. Read-only toolset inventory is implemented by tools.list in Python.
  // Mutation uses tools.configure with a different contract than REST.
  if (pathname === '/api/tools' || pathname === '/api/toolsets' || pathname === '/api/tools/toolsets') {
    if (method === 'GET') {
      const result = await supervisor.request<{ toolsets?: unknown[] }>('tools.list', {}, { profile })
      if (!result || !Array.isArray(result.toolsets)) throw new Error('Aro tools.list returned an invalid toolset inventory')
      return pathname === '/api/tools' ? result : result.toolsets
    }
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Toolset mutations require a verified tools.configure adapter.')
  }

  if (pathname === '/api/mcp/reload' && method === 'POST') {
    return supervisor.request('reload.mcp', { confirm: true, ...body }, { profile })
  }

  // 7. Desktop skills inventory, enable/disable and SKILL.md content reads
  // have dedicated Python RPC methods. skills.manage(list) returns a category
  // map and is NOT the renderer's detailed SkillInfo[] contract.
  if (pathname === '/api/skills' && method === 'GET') {
    const result = await supervisor.request<{ skills?: unknown[] }>('desktop.skills.list', {}, { profile })
    if (!result || !Array.isArray(result.skills)) throw new Error('Aro desktop.skills.list returned an invalid skills inventory')
    return result.skills
  }

  if (pathname === '/api/skills/toggle' && method === 'PUT') {
    if (typeof body.name !== 'string' || !body.name.trim() || typeof body.enabled !== 'boolean') {
      throw new Error('Aro skills toggle requires a skill name and boolean enabled flag')
    }
    const result = await supervisor.request<{ ok?: boolean; name?: string; enabled?: boolean }>(
      'desktop.skills.toggle', { name: body.name, enabled: body.enabled }, { profile }
    )
    if (!result || result.ok !== true || result.name !== body.name || result.enabled !== body.enabled) {
      throw new Error('Aro desktop.skills.toggle did not confirm the requested skill state')
    }
    return result
  }

  if (pathname === '/api/skills/content' && method === 'GET') {
    const name = url.searchParams.get('name')?.trim()
    if (!name) throw new Error('Aro skill content requires a skill name')
    const result = await supervisor.request<{ name?: string; content?: string; path?: string }>(
      'desktop.skills.content', { name }, { profile }
    )
    if (!result || result.name !== name || typeof result.content !== 'string' || typeof result.path !== 'string') {
      throw new Error('Aro desktop.skills.content returned an invalid skill document')
    }
    return result
  }

  if (pathname === '/api/skills' || pathname.startsWith('/api/skills/')) {
    // Hub install/update/uninstall run as background processes under the REST
    // API; a synchronous skills.manage call has a different ActionResponse.
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Skills Hub install/update/uninstall, search, preview and scan require native background-action parity.')
  }

  // 8. cron.manage(action=list) exists; cron.list does not.
  if (pathname === '/api/cron/jobs' && method === 'GET') {
    return supervisor.request('cron.manage', { action: 'list' }, { profile })
  }

  // Deliberately fail closed: a fake 200 makes renderer boot/skills look healthy.
  throw new AroStdioUnsupportedRouteError(method, rawPath)
}
