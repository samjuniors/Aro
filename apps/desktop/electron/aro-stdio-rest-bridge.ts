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

  // 2. The REST config API exposes a full document, defaults/schema and
  // environment management. The Python config.get/set RPCs are *keyed* commands.
  // Mapping config.get({}) or config.set({config}) here is incorrect and can
  // silently discard provider/settings changes. Wait for a full contract adapter.
  if (pathname === '/api/config' || pathname.startsWith('/api/config/') ||
      pathname === '/api/env' || pathname.startsWith('/api/env/')) {
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Full REST config/env parity is not implemented; keyed config.get/set are incompatible.')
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

  // 5. The renderer uses /api/model/info, /api/model/options and
  // /api/model/set with REST-specific response contracts. No models.list or
  // models.configure JSON-RPC methods are registered in the Python worker.
  if (pathname === '/api/models' || pathname.startsWith('/api/models/') ||
      pathname === '/api/model' || pathname.startsWith('/api/model/')) {
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Model REST parity is not implemented; no models.list/models.configure RPC exists.')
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

  // 7. The Python gateway registers skills.manage(action=list), NOT skills.list.
  // The renderer expects an array for GET /api/skills.
  if (pathname === '/api/skills' && method === 'GET') {
    const result = await supervisor.request<{ skills?: unknown[] }>('skills.manage', { action: 'list' }, { profile })
    if (!result || !Array.isArray(result.skills)) throw new Error('Aro skills.manage returned an invalid skills inventory')
    return result.skills
  }

  if (pathname === '/api/skills' || pathname.startsWith('/api/skills/')) {
    // In particular, hub/install returns a background ActionResponse that the
    // renderer polls. skills.manage(action=install) instead performs a synchronous
    // install and returns {installed,name}; it is NOT API-compatible. Likewise
    // the Python skills.manage dispatcher has no uninstall/toggle/update action.
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Skills Hub background actions and full lifecycle require a native parity adapter.')
  }

  // 8. cron.manage(action=list) exists; cron.list does not.
  if (pathname === '/api/cron/jobs' && method === 'GET') {
    return supervisor.request('cron.manage', { action: 'list' }, { profile })
  }

  // Deliberately fail closed: a fake 200 makes renderer boot/skills look healthy.
  throw new AroStdioUnsupportedRouteError(method, rawPath)
}
