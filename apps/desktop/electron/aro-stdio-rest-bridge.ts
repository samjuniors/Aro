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

export function isAroDirectStdioMode(supervisor: AroRuntimeSupervisor): boolean {
  return supervisor.getTransportMode() === 'direct-stdio'
}

export async function handleAroStdioApiRequest(
  request: RestApiRequest,
  supervisor: AroRuntimeSupervisor
): Promise<unknown> {
  const method = String(request.method || 'GET').toUpperCase()
  const rawPath = String(request.path || '').trim()
  const url = new URL(rawPath, 'http://localhost')
  const pathname = url.pathname
  const profile = request.profile || 'default'
  const body = (request.body && typeof request.body === 'object' ? request.body : {}) as Record<string, unknown>

  // 1. System & Liveness Status
  if (pathname === '/api/status' || pathname === '/api/system') {
    const diag = supervisor.getDiagnostics(profile)
    return {
      status: diag.state === 'ready' || diag.state === 'starting' ? 'ok' : 'degraded',
      mode: 'direct-stdio',
      transport: 'aro-direct-stdio',
      profile,
      ready: diag.state === 'ready',
      version: '1.0.0-beta.2',
      diagnostics: diag
    }
  }

  // 2. Configuration (`/api/config`, `/api/env`)
  if (pathname === '/api/config') {
    if (method === 'GET') {
      try {
        return await supervisor.request('config.get', {}, { profile })
      } catch {
        return { ok: true, config: {} }
      }
    }
    if (method === 'POST' || method === 'PATCH') {
      return await supervisor.request('config.set', body, { profile })
    }
  }

  if (pathname === '/api/env') {
    if (method === 'GET') {
      try {
        return await supervisor.request('config.get', { section: 'env' }, { profile })
      } catch {
        return { ok: true, env: {} }
      }
    }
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
      return await supervisor.request('profiles.configure', body, { profile })
    }
  }

  // 5. Models (`/api/models`)
  if (pathname === '/api/models' || pathname === '/api/models/options') {
    if (method === 'GET') {
      try {
        return await supervisor.request('models.list', {}, { profile })
      } catch {
        return { models: [], providers: [] }
      }
    }
    if (method === 'POST') {
      return await supervisor.request('models.configure', body, { profile })
    }
  }

  // 6. Tools & Toolsets (`/api/tools`, `/api/toolsets`)
  if (pathname === '/api/tools' || pathname === '/api/toolsets' || pathname === '/api/tools/toolsets') {
    if (method === 'GET') {
      return await supervisor.request('tools.list', {}, { profile })
    }
    if (method === 'POST') {
      return await supervisor.request('tools.manage', body, { profile })
    }
  }

  if (pathname === '/api/mcp/reload' && method === 'POST') {
    return await supervisor.request('reload.mcp', { confirm: true, ...body }, { profile })
  }

  // 7. Skills (`/api/skills`)
  if (pathname === '/api/skills') {
    if (method === 'GET') {
      return await supervisor.request('skills.list', {}, { profile })
    }
  }

  if (pathname === '/api/skills/hub/install' && method === 'POST') {
    return await supervisor.request('skills.manage', { action: 'install', ...body }, { profile })
  }

  if (pathname === '/api/skills/hub/uninstall' && method === 'POST') {
    return await supervisor.request('skills.manage', { action: 'uninstall', ...body }, { profile })
  }

  // 8. Cron / Background jobs (`/api/cron/jobs`)
  if (pathname === '/api/cron/jobs') {
    if (method === 'GET') {
      try {
        return await supervisor.request('cron.list', {}, { profile })
      } catch {
        return { jobs: [] }
      }
    }
  }

  // Unknown route fallback
  return {
    status: 'ok',
    mode: 'direct-stdio',
    unhandledRoute: pathname,
    message: `Aro stdio bridge handled ${method} ${pathname}`
  }
}
