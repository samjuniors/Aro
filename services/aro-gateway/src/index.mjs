/**
 * OLYQA Cloud Gateway: independently hosted, identity-verified BYOK AI ingress.
 * This is NOT the OLYQA local agent runtime or a remote terminal executor.
 * No provider secrets are stored, no model costs are charged to OLYQA by design.
 */

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const MAX_TOKEN_BYTES = 8192
const MAX_BODY_BYTES = 1024 * 1024
const JWKS_TTL_MS = 5 * 60 * 1000
const JWKS_MISSING_KID_REFRESH_MS = 30 * 1000
const jwksCache = new Map()

const AI_ROUTES = new Map([
  ['/v1/ai/openai/chat/completions', { provider: 'openai', upstream: 'chat/completions' }],
  ['/v1/ai/openai/responses', { provider: 'openai', upstream: 'responses' }],
  ['/v1/ai/anthropic/messages', { provider: 'anthropic', upstream: 'v1/messages' }],
  // The path an Anthropic SDK produces from base_url {gw}/v1/ai/anthropic (it appends /v1/messages).
  ['/v1/ai/anthropic/v1/messages', { provider: 'anthropic', upstream: 'v1/messages' }]
])

// Comma-separated Anthropic beta flags (e.g. fine-grained-tool-streaming-2025-05-14); nothing else.
const ANTHROPIC_BETA = /^[a-z0-9][a-z0-9.-]*(,[a-z0-9][a-z0-9.-]*)*$/

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders
    }
  })
}

// The header and `source` mark the gateway's OWN errors: an upstream response is relayed with its
// status and body but never its headers, so clients can tell "gateway said 401" from "provider said 401".
function fail(code, message, status = 400, headers = {}) {
  return json({ error: { code, message, source: 'aro-gateway' } }, status, { 'x-aro-gateway-error': code, ...headers })
}

function requiredConfig(env) {
  return Boolean(
    env?.ARO_DB &&
    typeof env.JWT_ISSUER === 'string' && env.JWT_ISSUER.startsWith('https://') &&
    typeof env.JWT_AUDIENCE === 'string' && env.JWT_AUDIENCE.length > 0 &&
    typeof env.JWT_JWKS_URL === 'string' && env.JWT_JWKS_URL.startsWith('https://')
  )
}

function intLimit(value, fallback, maximum) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= maximum ? parsed : null
}

function b64urlDecode(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid token encoding')
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4))
  return Uint8Array.from(binary, char => char.charCodeAt(0))
}

function decodeJson(bytes) {
  return JSON.parse(decoder.decode(bytes))
}

async function getJwk(env, kid, fetcher) {
  const url = new URL(env.JWT_JWKS_URL)
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new Error('Invalid configured JWKS URL')
  }

  const findSigningKey = keys => keys.find(key =>
    key.kid === kid && key.kty === 'RSA' && key.use !== 'enc' && (!key.alg || key.alg === 'RS256')
  )

  async function refreshKeys() {
    const response = await fetcher(url.href, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(3000) })
    if (!response.ok) throw new Error('JWKS unavailable')
    const raw = await response.text()
    if (raw.length > 65536) throw new Error('JWKS too large')
    const jwks = JSON.parse(raw)
    if (!Array.isArray(jwks?.keys) || jwks.keys.length > 30) throw new Error('Invalid JWKS')
    const next = { keys: jwks.keys, expires: Date.now() + JWKS_TTL_MS, lastRefresh: Date.now() }
    jwksCache.set(url.href, next)
    return next
  }

  let cached = jwksCache.get(url.href)
  if (!cached || cached.expires <= Date.now()) {
    cached = await refreshKeys()
  }

  let jwk = findSigningKey(cached.keys)
  // Identity providers rotate signing keys. Refresh on a new key ID, but throttle
  // attempts so attacker-supplied unknown key IDs cannot exhaust the JWKS origin.
  if (!jwk && Date.now() - cached.lastRefresh >= JWKS_MISSING_KID_REFRESH_MS) {
    cached = await refreshKeys()
    jwk = findSigningKey(cached.keys)
  }
  if (!jwk) throw new Error('Signing key unavailable')
  return jwk
}

/** RS256 only. Never trust token-supplied keys, algorithms or JWKS URLs. */
export async function verifyIdentity(token, env, fetcher = fetch) {
  if (typeof token !== 'string' || token.length < 32 || token.length > MAX_TOKEN_BYTES) {
    throw new Error('Invalid bearer token')
  }
  const segments = token.split('.')
  if (segments.length !== 3) throw new Error('Invalid JWT format')
  const [h, p, s] = segments
  const header = decodeJson(b64urlDecode(h))
  const payload = decodeJson(b64urlDecode(p))
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length > 128 || header.kid.length < 1) {
    throw new Error('Unsupported signing algorithm')
  }
  const jwk = await getJwk(env, header.kid, fetcher)
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  const verified = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(s), encoder.encode(`${h}.${p}`))
  if (!verified) throw new Error('Invalid signature')

  const now = Math.floor(Date.now() / 1000)
  if (payload.iss !== env.JWT_ISSUER ||
      !(payload.aud === env.JWT_AUDIENCE || (Array.isArray(payload.aud) && payload.aud.includes(env.JWT_AUDIENCE))) ||
      !Number.isSafeInteger(payload.exp) || payload.exp <= now ||
      (payload.nbf !== undefined && (!Number.isSafeInteger(payload.nbf) || payload.nbf > now + 30)) ||
      (payload.iat !== undefined && (!Number.isSafeInteger(payload.iat) || payload.iat > now + 30)) ||
      typeof payload.sub !== 'string' || payload.sub.trim().length < 1 || payload.sub.length > 200) {
    throw new Error('Invalid identity claims')
  }
  // Anonymous sign-in mints identities at will from the public API key, defeating per-user quotas.
  if (payload.firebase?.sign_in_provider === 'anonymous') throw new Error('Anonymous identities are not accepted')
  return { subject: payload.sub }
}

async function takeQuota(env, subject, scope, limit, day) {
  // One atomic SQLite write enforces limits across Workers isolates and regions.
  const row = await env.ARO_DB.prepare(`
    INSERT INTO usage_daily (subject, day_utc, scope, used)
    VALUES (?, ?, ?, 1)
    ON CONFLICT(subject, day_utc, scope) DO UPDATE
       SET used = used + 1 WHERE used < ?
    RETURNING used
  `).bind(subject, day, scope, limit).first()
  return row ? Number(row.used) : null
}

async function readBoundedBody(request) {
  const lengthHeader = request.headers.get('content-length')
  if (lengthHeader !== null && Number(lengthHeader) > MAX_BODY_BYTES) return null
  if (!request.body) return null
  const reader = request.body.getReader()
  const chunks = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > MAX_BODY_BYTES) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

function resolveUpstream(env, route) {
  const account = env.CF_ACCOUNT_ID
  const gateway = env.CF_AI_GATEWAY_ID
  if (!/^[a-f0-9]{32}$/i.test(account || '') || !/^[a-zA-Z0-9_-]{1,64}$/.test(gateway || '') ||
      typeof env.CF_AI_GATEWAY_TOKEN !== 'string' || !env.CF_AI_GATEWAY_TOKEN) return null
  const url = `https://gateway.ai.cloudflare.com/v1/${account}/${gateway}/${route.provider}/${route.upstream}`
  return url
}

// The relayed body must never carry the gateway's own `source` marker, in any spelling a JSON
// decoder turns into it (e.g. `aro-\u0067ateway`): parse JSON bodies and rewrite every string.
function scrubGatewayMarker(text) {
  const scrub = value => {
    if (typeof value === 'string') return value.replaceAll('aro-gateway', 'relayed-upstream')
    if (Array.isArray(value)) return value.map(scrub)
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [scrub(k), scrub(v)]))
    }
    return value
  }
  try {
    return JSON.stringify(scrub(JSON.parse(text)))
  } catch {
    return text.replaceAll('aro-gateway', 'relayed-upstream')
  }
}

// Everything that can reject a BYOK call is checked here, before any quota is taken, so a
// request the gateway refuses (too large, no key, bad JSON) never uses up the user's daily limit.
async function readByokRequest(request, env, route) {
  const key = request.headers.get('x-aro-provider-key')
  if (!key || key.length > 4096 || /[\r\n]/.test(key)) return fail('provider_key_required', 'Provide your own provider API key.', 400)
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return fail('json_required', 'Only JSON request bodies are accepted.', 415)
  }
  const beta = route.provider === 'anthropic' ? request.headers.get('anthropic-beta') : null
  if (beta !== null && (beta.length > 512 || !ANTHROPIC_BETA.test(beta))) {
    return fail('invalid_anthropic_beta', 'Invalid anthropic-beta header.', 400)
  }
  const bytes = await readBoundedBody(request)
  if (!bytes) return fail('body_too_large', 'Request body must be 1 MiB or smaller.', 413)
  let payload
  try { payload = decodeJson(bytes) } catch { return fail('invalid_json', 'Invalid JSON request.', 400) }
  if (!payload || Array.isArray(payload) || typeof payload !== 'object' ||
      typeof payload.model !== 'string' || payload.model.length < 1 || payload.model.length > 200) {
    return fail('invalid_model', 'A valid model is required.', 400)
  }
  const upstreamUrl = resolveUpstream(env, route)
  if (!upstreamUrl) return fail('upstream_not_configured', 'AI Gateway is not configured.', 503)
  return { key, beta, bytes, payload, upstreamUrl }
}

async function proxyByok(request, env, route, fetcher, { key, beta, bytes, payload, upstreamUrl }) {
  const headers = new Headers({
    'content-type': 'application/json',
    'accept': payload.stream === true ? 'text/event-stream' : 'application/json',
    'cf-aig-authorization': `Bearer ${env.CF_AI_GATEWAY_TOKEN}`,
    'cf-aig-collect-log': 'false',
    'cf-aig-no-wholesale': 'true'
  })
  if (route.provider === 'anthropic') {
    headers.set('x-api-key', key)
    headers.set('anthropic-version', '2023-06-01')
    if (beta) headers.set('anthropic-beta', beta)
  } else {
    headers.set('authorization', `Bearer ${key}`)
  }
  let upstream
  try {
    upstream = await fetcher(upstreamUrl, {
      method: 'POST', headers, body: bytes, redirect: 'error', signal: request.signal
    })
  } catch {
    return fail('provider_unavailable', 'Unable to reach AI provider.', 502)
  }
  const rawType = upstream.headers.get('content-type') || 'application/json'
  const contentType = rawType.startsWith('text/event-stream') ? 'text/event-stream' : 'application/json'
  // A relayed error body must never carry the gateway's own `source` marker (clients trust it to mean
  // "the gateway rejected this", e.g. sign-in). Error bodies are small JSON; successes stream untouched.
  const body = upstream.ok ? upstream.body : scrubGatewayMarker(await upstream.text())
  return new Response(body, {
    status: upstream.status,
    headers: {
      'content-type': contentType,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    }
  })
}

/** Exported separately for zero-credential local tests. */
export async function handleRequest(request, env, { fetcher = fetch } = {}) {
  const url = new URL(request.url)
  if (url.search || url.hash) return fail('invalid_request', 'Query parameters are not supported.', 400)
  if (request.method === 'GET' && url.pathname === '/health') {
    return json({ service: 'aro-cloud-gateway', status: 'ok' })
  }
  if (!requiredConfig(env)) return fail('service_unconfigured', 'Gateway is not configured.', 503)
  if (request.method === 'GET' && url.pathname === '/ready') {
    try {
      await env.ARO_DB.prepare('SELECT 1 AS ok').first()
      return json({ service: 'aro-cloud-gateway', status: 'ready', ai: Boolean(resolveUpstream(env, { provider: 'openai', upstream: 'chat/completions' })) })
    } catch {
      return fail('database_unavailable', 'Gateway database unavailable.', 503)
    }
  }

  const aiRoute = AI_ROUTES.get(url.pathname)
  if (!((request.method === 'GET' && (url.pathname === '/v1/me' || url.pathname === '/v1/usage')) ||
      (request.method === 'POST' && aiRoute))) {
    return fail('not_found', 'Route not found.', 404)
  }
  const auth = request.headers.get('authorization')
  if (!auth || !/^Bearer [^\s]+$/.test(auth)) return fail('unauthorized', 'Authentication required.', 401)
  let identity
  try { identity = await verifyIdentity(auth.slice(7), env, fetcher) } catch {
    return fail('unauthorized', 'Authentication failed.', 401)
  }

  const requestLimit = intLimit(env.DAILY_REQUEST_LIMIT, 100, 10000)
  const aiLimit = intLimit(env.DAILY_AI_LIMIT, 30, 10000)
  if (requestLimit === null || aiLimit === null) return fail('service_unconfigured', 'Invalid gateway quotas.', 503)
  const day = new Date().toISOString().slice(0, 10)
  let byok = null
  if (aiRoute) {
    byok = await readByokRequest(request, env, aiRoute)
    if (byok instanceof Response) return byok
  }
  let requestsUsed, aiUsed = null
  try {
    requestsUsed = await takeQuota(env, identity.subject, 'requests', requestLimit, day)
    if (requestsUsed === null) return fail('daily_request_limit', 'Daily request limit reached.', 429, { 'retry-after': '3600' })
    if (aiRoute) {
      aiUsed = await takeQuota(env, identity.subject, 'ai', aiLimit, day)
      if (aiUsed === null) return fail('daily_ai_limit', 'Daily AI request limit reached.', 429, { 'retry-after': '3600' })
    }
  } catch {
    return fail('database_unavailable', 'Gateway quota service unavailable.', 503)
  }
  if (aiRoute) return proxyByok(request, env, aiRoute, fetcher, byok)
  if (url.pathname === '/v1/me') {
    return json({ subject: identity.subject, mode: 'bring_your_own_key', managed_billing: false })
  }
  let aiTotal
  try {
    aiTotal = await env.ARO_DB.prepare(
      'SELECT used FROM usage_daily WHERE subject = ? AND day_utc = ? AND scope = ?'
    ).bind(identity.subject, day, 'ai').first()
  } catch {
    return fail('database_unavailable', 'Gateway usage service unavailable.', 503)
  }
  return json({
    day_utc: day,
    requests: { used: requestsUsed, limit: requestLimit },
    ai: { used: Number(aiTotal?.used || 0), limit: aiLimit }
  })
}

export default {
  fetch(request, env) {
    return handleRequest(request, env)
  }
}
