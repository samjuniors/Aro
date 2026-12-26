/**
 * aro-stdio-rest-bridge.ts — OLYQA Desktop direct stdio REST-to-JSON-RPC bridge.
 *
 * Translates renderer REST requests (`hermes:api`) to direct-stdio JSON-RPC
 * worker requests (`AroRuntimeSupervisor.request()`), eliminating the need for
 * an HTTP server, WebSocket port binding, or `hermes serve` process during
 * native desktop execution. Routes without a dedicated RPC are served by the
 * worker's `desktop.rest`, which runs the dashboard's own REST handlers
 * in-process, so every contract keeps hermes-serve parity.
 */

import { httpStatusError } from './api-transport'
import type { AroRuntimeSupervisor } from './aro-runtime-supervisor'

export interface RestApiRequest {
  method?: string
  path: string
  body?: unknown
  upload?: { filename?: string; contentType?: string; bytes: ArrayBuffer | Uint8Array }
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
    super(`OLYQA direct-stdio does not support ${method} ${path}: ${detail}`)
    this.name = 'AroStdioUnsupportedRouteError'
  }
}

/** The REST SessionInfo fields a native session.list row can truthfully fill. */
export interface NativeSessionInfo {
  id: string
  title: string | null
  preview: string | null
  started_at: number
  last_active: number
  archived?: boolean
  ended_at: null
  message_count: number
  source: string | null
  cwd?: string
  git_branch?: string
  git_repo_root?: string
  model: null
  is_active: boolean
  input_tokens: number
  output_tokens: number
  tool_call_count: number
  profile: string
}

/** Map worker session.list rows (already ordered most-recently-active first) to REST rows. */
export function toNativeSessionInfo(rows: unknown, profile: string): NativeSessionInfo[] {
  if (!Array.isArray(rows)) {
    throw new Error('OLYQA session.list returned an invalid session list')
  }

  return rows.flatMap(raw => {
    const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const id = typeof row.resolved_id === 'string' && row.resolved_id ? row.resolved_id : row.id

    if (typeof id !== 'string' || !id) {
      return []
    }
    const startedAt = typeof row.started_at === 'number' ? row.started_at : 0

    return [
      {
        id,
        title: typeof row.title === 'string' && row.title ? row.title : null,
        preview: typeof row.preview === 'string' && row.preview ? row.preview : null,
        started_at: startedAt,
        // Older workers omit last_active; their rows still arrive in last-active order.
        last_active: typeof row.last_active === 'number' ? row.last_active : startedAt,
        ...(row.archived === true ? { archived: true } : {}),
        ended_at: null,
        message_count: typeof row.message_count === 'number' ? row.message_count : 0,
        source: typeof row.source === 'string' && row.source ? row.source : null,
        // Workspace fields: without them a project's chats lose their folder in the sidebar and composer.
        ...(typeof row.cwd === 'string' && row.cwd ? { cwd: row.cwd } : {}),
        ...(typeof row.git_branch === 'string' && row.git_branch ? { git_branch: row.git_branch } : {}),
        ...(typeof row.git_repo_root === 'string' && row.git_repo_root ? { git_repo_root: row.git_repo_root } : {}),
        model: null,
        is_active: false,
        // Usage is not part of the compact row; zero means "not reported", never fabricated spend.
        input_tokens: 0,
        output_tokens: 0,
        tool_call_count: 0,
        profile
      }
    ]
  })
}

async function nativeSessionRows(
  supervisor: AroRuntimeSupervisor,
  profile: string,
  limit: number,
  archived: 'exclude' | 'include' | 'only' = 'exclude'
) {
  const result = await supervisor.request<{ sessions?: unknown }>('session.list', { limit, archived }, { profile })

  return toNativeSessionInfo(result?.sessions, profile)
}

/**
 * Serve a route through the worker's in-process dashboard REST app
 * (`desktop.rest`) with the same response semantics as `fetchJson` against
 * `hermes serve`: >=400 is an httpStatusError, an empty body is null, HTML is
 * never parsed as data.
 */
async function viaDashboardRest(
  request: RestApiRequest,
  method: string,
  path: string,
  profile: string,
  supervisor: AroRuntimeSupervisor
): Promise<unknown> {
  const upload = request.upload

  const result = await supervisor.request<{ status?: number; content_type?: string; text?: string }>(
    'desktop.rest',
    {
      method,
      path,
      body: request.body,
      timeout_ms: request.timeoutMs,
      ...(upload
        ? {
            upload: {
              filename: upload.filename,
              content_type: upload.contentType,
              bytes_b64: Buffer.from(upload.bytes as Uint8Array).toString('base64')
            }
          }
        : {})
    },
    { profile, timeoutMs: request.timeoutMs }
  )

  if (!result || !Number.isInteger(result.status) || typeof result.text !== 'string') {
    throw new Error('OLYQA desktop.rest returned an invalid response')
  }

  const status = result.status as number

  if (status >= 400) {
    throw httpStatusError(status, result.text)
  }

  if (status >= 300) {
    throw new Error(`OLYQA desktop.rest ${method} ${path} redirected (status ${status})`)
  }

  if (!result.text) {
    return null
  }

  if (/^\s*<(?:!doctype|html)/i.test(result.text) || String(result.content_type || '').includes('text/html')) {
    throw new Error(`OLYQA desktop.rest ${method} ${path} returned HTML, not JSON (status ${status})`)
  }

  try {
    return JSON.parse(result.text)
  } catch {
    throw new Error(`Invalid JSON from desktop.rest ${method} ${path} (status ${status}): ${result.text.slice(0, 200)}`)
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
    if (method !== 'GET') {
      throw new AroStdioUnsupportedRouteError(method, rawPath)
    }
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
  // Writes (full-document, optimistic-concurrency) go to the REST handler.
  if (pathname === '/api/config' && method === 'GET' && url.searchParams.get('include_defaults') !== 'false') {
    const result = await supervisor.request<{ config?: Record<string, unknown> }>(
      'config.get',
      { key: 'full' },
      { profile }
    )

    if (!result?.config || Array.isArray(result.config) || typeof result.config !== 'object') {
      throw new Error('OLYQA config.get(full) returned an invalid config document')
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

  // 3. Sessions. Listings are served from the worker's session.list (one
  // profile: the worker's own) in the REST SessionInfo/PaginatedSessions shape.
  const listParam = (key: string) => url.searchParams.get(key) || ''
  const listCsv = (key: string) =>
    listParam(key)
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  const listCap = (key: string, fallback: number) => Math.min(500, Math.max(1, Number(listParam(key)) || fallback))

  if (method === 'GET' && pathname === '/api/profiles/sessions/sidebar') {
    const recentsLimit = listCap('recents_limit', 20)
    const cronLimit = listCap('cron_limit', 50)
    const messagingLimit = listCap('messaging_limit', 100)
    const rows = await nativeSessionRows(supervisor, profile, Math.max(recentsLimit, cronLimit, messagingLimit) * 2)

    const slice = (keep: (row: NativeSessionInfo) => boolean, cap: number) => {
      // Same as the REST sidebar: every slice hides never-used sessions.
      const sessions = rows.filter(row => row.message_count >= 1 && keep(row))

      return { sessions: sessions.slice(0, cap), profiles_truncated: { [profile]: sessions.length > cap } }
    }

    const recentsExclude = new Set(listCsv('recents_exclude'))
    const messagingExclude = new Set(listCsv('messaging_exclude'))
    const recentsProfile = listParam('recents_profile') || 'all'

    return {
      recents:
        recentsProfile === 'all' || recentsProfile === profile
          ? slice(row => !recentsExclude.has(row.source ?? ''), recentsLimit)
          : { sessions: [], profiles_truncated: {} },
      cron: slice(row => row.source === 'cron', cronLimit),
      messaging: slice(row => !messagingExclude.has(row.source ?? ''), messagingLimit)
    }
  }

  if (method === 'GET' && (pathname === '/api/sessions' || pathname === '/api/profiles/sessions')) {
    const limit = listCap('limit', 50)
    const requestedProfile = listParam('profile') || 'all'
    const archivedParam = listParam('archived')
    const archived = archivedParam === 'only' || archivedParam === 'include' ? archivedParam : 'exclude'

    if (requestedProfile !== 'all' && requestedProfile !== profile) {
      return { sessions: [], total: 0, limit, offset: 0 }
    }

    const minMessages = Number(listParam('min_messages')) || 0
    const source = listParam('source')
    const exclude = new Set(listCsv('exclude_sources'))

    const sessions = (await nativeSessionRows(supervisor, profile, limit * 2, archived))
      .filter(row => row.message_count >= minMessages)
      .filter(row => (source ? row.source === source : !exclude.has(row.source ?? '')))
      .slice(0, limit)

    return { sessions, total: sessions.length, limit, offset: 0 }
  }

  if (pathname === '/api/sessions') {
    if (method === 'POST') {
      return await supervisor.request('session.create', body, { profile })
    }
  }

  const sessionMatch = pathname.match(/^\/api\/sessions\/([^/]+)(?:\/(.*))?$/)

  if (sessionMatch) {
    const sessionId = decodeURIComponent(sessionMatch[1])
    const subRoute = sessionMatch[2]

    // GET /api/sessions/:id and /messages fall through to desktop.rest: they address STORED
    // sessions, while session.history only knows sessions live in this worker ("session not found").
    if (!subRoute) {
      if (method === 'DELETE') {
        return await supervisor.request('session.delete', { session_id: sessionId }, { profile })
      }
    } else if (subRoute === 'resume' && method === 'POST') {
      return await supervisor.request('session.resume', { session_id: sessionId, ...body }, { profile })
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

    const result = await supervisor.request<{ providers?: unknown[] }>(
      'model.options',
      {
        refresh: flag('refresh'),
        include_unconfigured: flag('include_unconfigured'),
        explicit_only: flag('explicit_only')
      },
      { profile, timeoutMs: request.timeoutMs }
    )

    if (!result || !Array.isArray(result.providers)) {
      throw new Error('OLYQA model.options returned an invalid provider inventory')
    }

    return result
  }

  // model/info's context/capability probing is not available as one RPC;
  // the keyed provider getter supplies the truthful active model/provider pair.
  // Optional context metadata must not be fabricated.
  if (pathname === '/api/model/info' && method === 'GET') {
    const result = await supervisor.request<{ model?: unknown; provider?: unknown }>(
      'config.get',
      { key: 'provider' },
      { profile, timeoutMs: request.timeoutMs }
    )

    if (!result || typeof result.model !== 'string' || typeof result.provider !== 'string') {
      throw new Error('OLYQA config.get(provider) returned invalid model info')
    }

    return { model: result.model, provider: result.provider }
  }

  // 6. Read-only toolset inventory is implemented by tools.list in Python.
  // Mutations go to the REST handler (tools.configure has a different contract).
  if (
    (pathname === '/api/tools' || pathname === '/api/toolsets' || pathname === '/api/tools/toolsets') &&
    method === 'GET'
  ) {
    const result = await supervisor.request<{ toolsets?: unknown[] }>('tools.list', {}, { profile })

    if (!result || !Array.isArray(result.toolsets)) {
      throw new Error('OLYQA tools.list returned an invalid toolset inventory')
    }

    return pathname === '/api/tools' ? result : result.toolsets
  }

  if (pathname === '/api/mcp/reload' && method === 'POST') {
    return supervisor.request('reload.mcp', { confirm: true, ...body }, { profile })
  }

  // 7. Desktop skills inventory, enable/disable and SKILL.md content reads
  // have dedicated Python RPC methods. skills.manage(list) returns a category
  // map and is NOT the renderer's detailed SkillInfo[] contract.
  if (pathname === '/api/skills' && method === 'GET') {
    const result = await supervisor.request<{ skills?: unknown[] }>('desktop.skills.list', {}, { profile })

    if (!result || !Array.isArray(result.skills)) {
      throw new Error('OLYQA desktop.skills.list returned an invalid skills inventory')
    }

    return result.skills
  }

  if (pathname === '/api/skills/toggle' && method === 'PUT') {
    if (typeof body.name !== 'string' || !body.name.trim() || typeof body.enabled !== 'boolean') {
      throw new Error('OLYQA skills toggle requires a skill name and boolean enabled flag')
    }

    const result = await supervisor.request<{ ok?: boolean; name?: string; enabled?: boolean }>(
      'desktop.skills.toggle',
      { name: body.name, enabled: body.enabled },
      { profile }
    )

    if (!result || result.ok !== true || result.name !== body.name || result.enabled !== body.enabled) {
      throw new Error('OLYQA desktop.skills.toggle did not confirm the requested skill state')
    }

    return result
  }

  if (pathname === '/api/skills/content' && method === 'GET') {
    const name = url.searchParams.get('name')?.trim()

    if (!name) {
      throw new Error('OLYQA skill content requires a skill name')
    }

    const result = await supervisor.request<{ name?: string; content?: string; path?: string }>(
      'desktop.skills.content',
      { name },
      { profile }
    )

    if (!result || result.name !== name || typeof result.content !== 'string' || typeof result.path !== 'string') {
      throw new Error('OLYQA desktop.skills.content returned an invalid skill document')
    }

    return result
  }

  // Skills Hub discovery is read-only. Preserve exact REST DTOs so the
  // existing Capabilities UI can use the native Python worker without an HTTP
  // server. Installation/update/removal are NOT proxied through sync methods.
  if (method === 'GET' && pathname === '/api/skills/hub/official') {
    const result = await supervisor.request<{ skills?: unknown[] }>(
      'desktop.skills.hub.official',
      {},
      { profile, timeoutMs: request.timeoutMs }
    )

    if (!result || !Array.isArray(result.skills)) {
      throw new Error('Invalid native official skills catalog')
    }

    return result
  }

  if (method === 'GET' && pathname === '/api/skills/hub/sources') {
    const result = await supervisor.request<{ sources?: unknown[]; installed?: unknown }>(
      'desktop.skills.hub.sources',
      {},
      { profile, timeoutMs: request.timeoutMs }
    )

    if (!result || !Array.isArray(result.sources) || !result.installed || typeof result.installed !== 'object') {
      throw new Error('Invalid native skills sources catalog')
    }

    return result
  }

  if (method === 'GET' && pathname === '/api/skills/hub/search') {
    const query = url.searchParams.get('q') || ''

    if (!query.trim()) {
      return { results: [], source_counts: {}, timed_out: [], installed: {} }
    }
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20))

    const result = await supervisor.request<{
      results?: unknown[]
      source_counts?: unknown
      timed_out?: unknown
      installed?: unknown
    }>(
      'desktop.skills.hub.search',
      { query, source: url.searchParams.get('source') || 'all', limit },
      { profile, timeoutMs: request.timeoutMs }
    )

    if (
      !result ||
      !Array.isArray(result.results) ||
      !Array.isArray(result.timed_out) ||
      !result.installed ||
      typeof result.installed !== 'object' ||
      !result.source_counts ||
      typeof result.source_counts !== 'object'
    ) {
      throw new Error('Invalid native skills search response')
    }

    return result
  }

  if (method === 'GET' && (pathname === '/api/skills/hub/preview' || pathname === '/api/skills/hub/scan')) {
    const identifier = url.searchParams.get('identifier')?.trim()

    if (!identifier) {
      throw new Error('A Skills Hub identifier is required for preview or scan')
    }
    const preview = pathname.endsWith('/preview')

    const result = await supervisor.request<Record<string, unknown>>(
      preview ? 'desktop.skills.hub.preview' : 'desktop.skills.hub.scan',
      { identifier },
      { profile, timeoutMs: request.timeoutMs }
    )

    if (
      !result ||
      result.identifier !== identifier ||
      (preview
        ? typeof result.skill_md !== 'string' || !Array.isArray(result.files)
        : !Array.isArray(result.findings) || !['allow', 'ask', 'block'].includes(String(result.policy)))
    ) {
      throw new Error(preview ? 'Invalid native skills preview' : 'Invalid native skills security scan')
    }

    return result
  }

  // Native installs return a tracked action ID, not a synchronous success.
  // The Python job re-runs installer security scanning before filesystem writes.
  if (pathname === '/api/skills/hub/install' && method === 'POST') {
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : ''

    if (!identifier || identifier.length > 2048 || !identifier.includes('/')) {
      throw new Error('OLYQA Skills Hub install requires a full identifier')
    }

    const result = await supervisor.request<{ ok?: boolean; name?: string; pid?: null }>(
      'desktop.skills.hub.install',
      { identifier },
      { profile, timeoutMs: request.timeoutMs }
    )

    if (
      !result ||
      result.ok !== true ||
      typeof result.name !== 'string' ||
      !result.name.startsWith('aro-skills-install-')
    ) {
      throw new Error('OLYQA native installer did not return a valid tracked action')
    }

    return result
  }

  // getActionStatus() polls this route until running=false. An inaccessible or
  // expired job is an error from Python, never reported as a successful exit.
  // Other actions (updates, gateway restarts) are the dashboard's own and go to REST.
  const nativeSkillsAction = /^aro-skills-(?:install|update|uninstall)-[a-f0-9]{20}$/
  const actionMatch = pathname.match(/^\/api\/actions\/([^/]+)\/status$/)

  if (actionMatch && method === 'GET' && nativeSkillsAction.test(decodeURIComponent(actionMatch[1]))) {
    const name = decodeURIComponent(actionMatch[1])
    const lines = Math.min(2000, Math.max(1, Number(url.searchParams.get('lines')) || 200))

    const result = await supervisor.request<{
      name?: string
      running?: boolean
      exit_code?: number | null
      pid?: number | null
      lines?: unknown[]
    }>('desktop.skills.hub.action_status', { name, lines }, { profile, timeoutMs: request.timeoutMs })

    if (
      !result ||
      result.name !== name ||
      typeof result.running !== 'boolean' ||
      !Array.isArray(result.lines) ||
      result.lines.some(line => typeof line !== 'string') ||
      (result.running === false && typeof result.exit_code !== 'number')
    ) {
      throw new Error('OLYQA native installer returned an invalid action status')
    }

    return result
  }

  const cancelMatch = pathname.match(/^\/api\/actions\/([^/]+)\/cancel$/)

  if (cancelMatch && method === 'POST' && nativeSkillsAction.test(decodeURIComponent(cancelMatch[1]))) {
    const name = decodeURIComponent(cancelMatch[1])

    const result = await supervisor.request<{ ok?: boolean; canceled?: boolean; name?: string; reason?: string }>(
      'desktop.skills.hub.cancel',
      { name },
      { profile, timeoutMs: request.timeoutMs }
    )

    if (
      !result ||
      typeof result.ok !== 'boolean' ||
      typeof result.canceled !== 'boolean' ||
      (result.canceled && (result.ok !== true || result.name !== name))
    ) {
      throw new Error('OLYQA native installer returned an invalid cancel acknowledgment')
    }

    return result
  }

  // Destructive Skills Hub changes are an explicit two-phase protocol.
  // Preview is read-only; committing requires the same profile, a short-lived
  // one-time plan token and a literal confirmed=true flag.
  if (pathname === '/api/skills/hub/mutation/plan' && method === 'GET') {
    const kind = url.searchParams.get('kind') || ''
    const name = url.searchParams.get('name')?.trim() || ''

    if (!['update', 'uninstall'].includes(kind) || !name || name.length > 128) {
      throw new Error('OLYQA Skills Hub plan requires a supported operation and installed skill name')
    }

    const result = await supervisor.request<{
      token?: string
      kind?: string
      name?: string
      identifier?: string
      current_hash?: string
      requires_confirmation?: boolean
      local_edits?: boolean
    }>('desktop.skills.hub.mutation_plan', { kind, name }, { profile, timeoutMs: request.timeoutMs })

    if (
      !result ||
      result.kind !== kind ||
      result.name !== name ||
      typeof result.token !== 'string' ||
      !result.token ||
      typeof result.identifier !== 'string' ||
      typeof result.current_hash !== 'string' ||
      result.requires_confirmation !== true ||
      result.local_edits !== false
    ) {
      throw new Error('Native Skills Hub mutation plan is malformed')
    }

    return result
  }

  if (pathname === '/api/skills/hub/mutation/commit' && method === 'POST') {
    if (typeof body.token !== 'string' || !body.token || body.token.length > 128 || body.confirmed !== true) {
      throw new Error('Native Skills Hub mutation requires an approved plan token')
    }

    const result = await supervisor.request<{ name?: string; ok?: boolean; pid?: number | null }>(
      'desktop.skills.hub.mutation_commit',
      { token: body.token, confirmed: true },
      { profile, timeoutMs: request.timeoutMs }
    )

    if (
      !result ||
      result.ok !== true ||
      typeof result.name !== 'string' ||
      !/^aro-skills-(?:update|uninstall)-[a-f0-9]{20}$/.test(result.name)
    ) {
      throw new Error('OLYQA native mutation did not return a valid tracked action')
    }

    return result
  }

  if (pathname.startsWith('/api/skills/hub/')) {
    // Hub install/update/uninstall go only through the tracked native protocol above.
    throw new AroStdioUnsupportedRouteError(method, rawPath, 'Skills Hub changes use the native plan/commit protocol.')
  }

  // /api/cron/jobs goes through the dashboard REST handler like the job actions: cron.manage's list
  // answers in the agent tool's shape (job_id, display schedule), which the Routines page can't use.
  return viaDashboardRest(request, method, rawPath, profile, supervisor)
}
