import assert from 'node:assert/strict'
import { generateKeyPairSync, webcrypto } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { handleRequest } from '../src/index.mjs'

const nowSeconds = () => Math.floor(Date.now() / 1000)
const base64url = input => Buffer.from(typeof input === 'string' ? input : JSON.stringify(input)).toString('base64url')

function fixture({ requestLimit = 100, aiLimit = 30 } = {}) {
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE usage_daily (
    subject TEXT NOT NULL,
    day_utc TEXT NOT NULL,
    scope TEXT NOT NULL,
    used INTEGER NOT NULL,
    PRIMARY KEY(subject, day_utc, scope)
  ) WITHOUT ROWID;`)
  let keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 })
  let kid = crypto.randomUUID()
  let jwk = { ...keyPair.publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' }
  const issuer = `https://idp.example/${crypto.randomUUID()}`
  const jwksUrl = `${issuer}/jwks`
  const seen = []
  let jwksFetches = 0
  function rotateSigningKey() {
    keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 })
    kid = crypto.randomUUID()
    jwk = { ...keyPair.publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' }
  }
  const env = {
    ARO_DB: {
      prepare(sql) {
        return {
          async first() {
            return db.prepare(sql).get()
          },
          bind(...parameters) {
            return { async first() { return db.prepare(sql).get(...parameters) } }
          }
        }
      }
    },
    JWT_ISSUER: issuer,
    JWT_AUDIENCE: 'aro-desktop',
    JWT_JWKS_URL: jwksUrl,
    CF_ACCOUNT_ID: 'abcdef0123456789abcdef0123456789',
    CF_AI_GATEWAY_ID: 'aro',
    CF_AI_GATEWAY_TOKEN: 'cf-test-token',
    DAILY_REQUEST_LIMIT: String(requestLimit),
    DAILY_AI_LIMIT: String(aiLimit)
  }
  async function sign({ subject = 'user-1', ...overrides } = {}) {
    const head = base64url({ alg: 'RS256', kid, typ: 'JWT' })
    const body = base64url({
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
      sub: subject,
      iat: nowSeconds() - 10,
      exp: nowSeconds() + 3600,
      ...overrides
    })
    const input = `${head}.${body}`
    const signed = webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',
      await webcrypto.subtle.importKey('jwk', keyPair.privateKey.export({ format: 'jwk' }), {
        name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'
      }, false, ['sign']),
      new TextEncoder().encode(input))
    return `${input}.${Buffer.from(await signed).toString('base64url')}`
  }
  const fetcher = async (url, init) => {
    if (url === jwksUrl) {
      jwksFetches++
      return Response.json({ keys: [jwk] })
    }
    seen.push({ url, init })
    return new Response(init.body, { status: 201, headers: { 'content-type': 'application/json', 'set-cookie': 'secret-cookie=1' } })
  }
  function req(path, { token, method = 'GET', key, body, contentType = 'application/json', extraHeaders = {} } = {}) {
    const headers = { ...extraHeaders }
    if (token) headers.authorization = `Bearer ${token}`
    if (key) headers['x-aro-provider-key'] = key
    if (body) headers['content-type'] = contentType
    return new Request(`https://aro.example${path}`, {
      method,
      headers,
      ...(body ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {})
    })
  }
  async function get(path, args = {}) {
    return handleRequest(req(path, args), env, { fetcher })
  }
  return { db, env, sign, seen, fetcher, req, get, rotateSigningKey, getJwksFetches: () => jwksFetches }
}

test('health, readiness, and fail-closed misconfiguration', async () => {
  const f = fixture()
  assert.deepEqual(await (await f.get('/health')).json(), { service: 'aro-cloud-gateway', status: 'ok' })
  assert.equal((await f.get('/ready')).status, 200)
  delete f.env.JWT_AUDIENCE
  assert.equal((await f.get('/ready')).status, 503)
})

test('requires signed valid OIDC identity and rejects invalid audience, issuer, signature and expiry', async () => {
  const f = fixture()
  assert.equal((await f.get('/v1/me')).status, 401)
  const token = await f.sign()
  const good = await f.get('/v1/me', { token })
  assert.equal(good.status, 200)
  assert.deepEqual(await good.json(), { subject: 'user-1', mode: 'bring_your_own_key', managed_billing: false })
  assert.equal((await f.get('/v1/me', { token: `${token.slice(0, -3)}xyz` })).status, 401)
  assert.equal((await f.get('/v1/me', { token: await f.sign({ iss: 'https://evil.example' }) })).status, 401)
  assert.equal((await f.get('/v1/me', { token: await f.sign({ aud: 'wrong-client' }) })).status, 401)
  assert.equal((await f.get('/v1/me', { token: await f.sign({ exp: nowSeconds() - 10 }) })).status, 401)
})

// Anonymous Firebase sign-in mints unlimited identities from the public API key, so a per-user
// quota keyed on such a subject is no quota at all.
test('rejects anonymous identities even when the token is otherwise valid', async () => {
  const f = fixture()
  const anon = await f.sign({ firebase: { sign_in_provider: 'anonymous', identities: {} } })
  assert.equal((await f.get('/v1/me', { token: anon })).status, 401)
  const google = await f.sign({ firebase: { sign_in_provider: 'google.com', identities: {} } })
  assert.equal((await f.get('/v1/me', { token: google })).status, 200)
})

test('usage and quota are attributed to the verified subject only; client-supplied identity is ignored', async () => {
  const f = fixture({ requestLimit: 3 })
  const a = await f.sign({ subject: 'user-a' })
  const b = await f.sign({ subject: 'user-b' })
  // A client claiming to be someone else via headers cannot shift spend or read their usage.
  const spoof = { 'x-aro-subject': 'user-b', 'x-forwarded-user': 'user-b' }
  assert.equal((await f.get('/v1/me', { token: a, extraHeaders: spoof })).status, 200)
  assert.equal((await f.get('/v1/me', { token: a, extraHeaders: spoof })).status, 200)
  const usageB = await (await f.get('/v1/usage', { token: b })).json()
  assert.equal(usageB.requests.used, 1)
  const usageA = await (await f.get('/v1/usage', { token: a })).json()
  assert.equal(usageA.requests.used, 3)
  assert.equal((await f.get('/v1/me', { token: a })).status, 429)
  assert.equal((await f.get('/v1/me', { token: b })).status, 200)
})

test('enforces atomic D1-backed per-user request quotas, not global shared quotas', async () => {
  const f = fixture({ requestLimit: 2 })
  const token = await f.sign()
  assert.equal((await f.get('/v1/me', { token })).status, 200)
  assert.equal((await f.get('/v1/usage', { token })).status, 200)
  const blocked = await f.get('/v1/me', { token })
  assert.equal(blocked.status, 429)
  assert.equal((await blocked.json()).error.code, 'daily_request_limit')
  assert.equal((await f.get('/v1/me', { token: await f.sign({ subject: 'another-user' }) })).status, 200)
  assert.equal(f.db.prepare('SELECT used FROM usage_daily WHERE subject = ? AND scope = ?').get('user-1', 'requests').used, 2)
})

test('OpenAI BYOK proxy forwards only fixed provider routes and never leaks keys in response', async () => {
  // aiLimit 1: the keyless request below is refused before quota, so it uses none of it.
  const f = fixture({ aiLimit: 1 })
  const token = await f.sign()
  const path = '/v1/ai/openai/chat/completions'
  assert.equal((await f.get(path, { method: 'POST', token, body: { model: 'gpt-x', messages: [] } })).status, 400)
  const result = await f.get(path, {
    method: 'POST', token, key: 'sk-test-provider', body: { model: 'gpt-x', messages: [{ role: 'user', content: 'hello' }] }
  })
  assert.equal(result.status, 201)
  assert.match(f.seen[0].url, /^https:\/\/gateway\.ai\.cloudflare\.com\/v1\/abcdef0123456789abcdef0123456789\/aro\/openai\/chat\/completions$/)
  assert.equal(f.seen[0].init.headers.get('authorization'), 'Bearer sk-test-provider')
  assert.equal(f.seen[0].init.headers.get('cf-aig-authorization'), 'Bearer cf-test-token')
  assert.equal(result.headers.get('set-cookie'), null)
  assert.equal(result.headers.get('cache-control'), 'no-store')
  assert.equal(result.headers.get('cf-aig-authorization'), null)
  assert.equal((await f.get(path, { method: 'POST', token, key: 'sk-test-provider', body: { model: 'gpt-x' } })).status, 429)
  assert.equal(f.seen.length, 1)
  assert.equal((await f.get('/v1/ai/openai/https://evil.example', { method: 'POST', token, key: 'bad', body: { model: 'gpt-x' } })).status, 404)
})

test('Anthropic BYOK route uses x-api-key and supports streaming', async () => {
  const f = fixture()
  const token = await f.sign()
  const res = await f.get('/v1/ai/anthropic/messages', {
    method: 'POST', token, key: 'anthropic-user-key', body: { model: 'claude-example', max_tokens: 200, stream: true, messages: [] }
  })
  assert.equal(res.status, 201)
  assert.match(f.seen[0].url, /\/anthropic\/v1\/messages$/)
  assert.equal(f.seen[0].init.headers.get('authorization'), null)
  assert.equal(f.seen[0].init.headers.get('x-api-key'), 'anthropic-user-key')
  assert.equal(f.seen[0].init.headers.get('accept'), 'text/event-stream')
})

test('SDK-shaped paths reach the same upstreams as the documented routes', async () => {
  // OpenAI SDKs append /chat/completions and /responses to base_url {gw}/v1/ai/openai;
  // Anthropic SDKs append /v1/messages to base_url {gw}/v1/ai/anthropic.
  const f = fixture()
  const token = await f.sign()
  const cases = [
    ['/v1/ai/anthropic/v1/messages', /\/anthropic\/v1\/messages$/, { model: 'claude-example', max_tokens: 10, messages: [] }],
    ['/v1/ai/openai/chat/completions', /\/openai\/chat\/completions$/, { model: 'gpt-x', messages: [] }],
    ['/v1/ai/openai/responses', /\/openai\/responses$/, { model: 'gpt-x', input: 'hi' }]
  ]
  for (const [path, upstream, body] of cases) {
    const res = await f.get(path, { method: 'POST', token, key: 'user-key', body })
    assert.equal(res.status, 201, path)
    assert.match(f.seen.at(-1).url, upstream)
  }
  const usage = await (await f.get('/v1/usage', { token })).json()
  assert.equal(usage.ai.used, cases.length, 'aliases count toward the AI quota like any AI call')
})

test('Anthropic beta flags pass through only when well-formed', async () => {
  const f = fixture()
  const token = await f.sign()
  const body = { model: 'claude-example', max_tokens: 10, messages: [] }
  const send = beta => f.get('/v1/ai/anthropic/v1/messages', { method: 'POST', token, key: 'k', body, extraHeaders: { 'anthropic-beta': beta } })
  assert.equal((await send('fine-grained-tool-streaming-2025-05-14,interleaved-thinking-2025-05-14')).status, 201)
  assert.equal(f.seen.at(-1).init.headers.get('anthropic-beta'), 'fine-grained-tool-streaming-2025-05-14,interleaved-thinking-2025-05-14')
  assert.equal(f.seen.at(-1).init.headers.get('anthropic-version'), '2023-06-01')
  const seenBefore = f.seen.length
  assert.equal((await send('x'.repeat(600))).status, 400)
  assert.equal((await send('bad value; injected')).status, 400)
  assert.equal(f.seen.length, seenBefore, 'a malformed beta header never reaches the provider')
  // OpenAI routes never forward Anthropic headers.
  await f.get('/v1/ai/openai/chat/completions', { method: 'POST', token, key: 'k', body: { model: 'gpt-x', messages: [] }, extraHeaders: { 'anthropic-beta': 'x-1' } })
  assert.equal(f.seen.at(-1).init.headers.get('anthropic-beta'), null)
})

test('rejects oversized bodies, invalid content-types, and unconfigured provider routing', async () => {
  const f = fixture()
  const token = await f.sign()
  const path = '/v1/ai/openai/responses'
  assert.equal((await f.get(path, { method: 'POST', token, key: 'k', body: '{}', contentType: 'text/plain' })).status, 415)
  assert.equal((await f.get(path, { method: 'POST', token, key: 'k', body: { model: 'm', input: 'x'.repeat(1024 * 1024) } })).status, 413)
  delete f.env.CF_AI_GATEWAY_TOKEN
  const res = await f.get(path, { method: 'POST', token, key: 'k', body: { model: 'm', input: 'hello' } })
  assert.equal(res.status, 503)
  assert.equal(f.seen.length, 0)
})

test('does not enable permissive CORS or third-party redirects', async () => {
  const f = fixture()
  const res = await f.get('/health')
  assert.equal(res.headers.get('access-control-allow-origin'), null)
  assert.equal((await f.get('/health?url=https://evil.example')).status, 400)
  assert.equal((await f.get('/v1/ai/openai/chat/completions', { method: 'GET' })).status, 404)
})

test('refreshes signing keys on rotation after a bounded refresh interval', async () => {
  const f = fixture()
  const first = await f.sign()
  assert.equal((await f.get('/v1/me', { token: first })).status, 200)
  assert.equal(f.getJwksFetches(), 1)
  f.rotateSigningKey()
  // A newly signed token is rejected while key-miss refresh is throttled.
  const rotated = await f.sign()
  assert.equal((await f.get('/v1/me', { token: rotated })).status, 401)
  assert.equal(f.getJwksFetches(), 1)

  // Simulate cache ageing without a real 30-second wait.
  const now = Date.now
  try {
    Date.now = () => now() + 31_000
    assert.equal((await f.get('/v1/me', { token: rotated })).status, 200)
    assert.equal(f.getJwksFetches(), 2)
    assert.equal((await f.get('/v1/me', { token: first })).status, 401)
  } finally {
    Date.now = now
  }
})

test("marks only the gateway's own errors, never a relayed provider error", async () => {
  const f = fixture()
  const own = await f.get('/v1/me')
  assert.equal(own.status, 401)
  assert.equal(own.headers.get('x-aro-gateway-error'), 'unauthorized')
  assert.deepEqual((await own.json()).error, { code: 'unauthorized', message: 'Authentication required.', source: 'aro-gateway' })

  const token = await f.sign()
  const provider401 = async (url, init) => url.includes('/aro/openai/')
    ? new Response('{"error":{"code":"unauthorized"}}', {
      status: 401, headers: { 'content-type': 'application/json', 'x-aro-gateway-error': 'unauthorized' }
    })
    : f.fetcher(url, init)
  const relayed = await handleRequest(f.req('/v1/ai/openai/chat/completions', {
    method: 'POST', token, key: 'sk-bad', body: { model: 'gpt-x', messages: [] }
  }), f.env, { fetcher: provider401 })
  assert.equal(relayed.status, 401)
  assert.equal(relayed.headers.get('x-aro-gateway-error'), null)
  assert.equal((await relayed.json()).error.source, undefined)
})

test("a relayed provider error cannot carry the gateway's own source marker", async () => {
  const f = fixture()
  const token = await f.sign()
  const forged = async (url, init) => url.includes('/aro/openai/')
    ? new Response('{"error":{"code":"unauthorized","source":"aro-gateway"}}', { status: 401, headers: { 'content-type': 'application/json' } })
    : f.fetcher(url, init)
  const relayed = await handleRequest(f.req('/v1/ai/openai/chat/completions', {
    method: 'POST', token, key: 'sk-bad', body: { model: 'gpt-x', messages: [] }
  }), f.env, { fetcher: forged })
  assert.equal(relayed.status, 401)
  assert.doesNotMatch(await relayed.text(), /["']aro-gateway["']/)
})

test('requests the gateway refuses before forwarding do not use up the daily quota', async () => {
  const f = fixture({ requestLimit: 1, aiLimit: 1 })
  const token = await f.sign()
  const path = '/v1/ai/openai/chat/completions'
  assert.equal((await f.get(path, { method: 'POST', token, key: 'k', body: { model: 'm', input: 'x'.repeat(1024 * 1024) } })).status, 413)
  assert.equal((await f.get(path, { method: 'POST', token, body: { model: 'm', messages: [] } })).status, 400)
  assert.equal((await f.get(path, { method: 'POST', token, key: 'k', body: '{', contentType: 'application/json' })).status, 400)
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM usage_daily').get().n, 0)
  // The one allowed request still goes through after the refused ones.
  assert.equal((await f.get(path, { method: 'POST', token, key: 'k', body: { model: 'm', messages: [] } })).status, 201)
  assert.equal(f.seen.length, 1)
})

test('a relayed error cannot spell the source marker with JSON escapes either', async () => {
  const f = fixture()
  const token = await f.sign()
  const forged = async (url, init) => url.includes('/aro/openai/')
    ? new Response('{"error":{"code":"unauthorized","source":"aro-\\u0067ateway"}}', { status: 401, headers: { 'content-type': 'application/json' } })
    : f.fetcher(url, init)
  const relayed = await handleRequest(f.req('/v1/ai/openai/chat/completions', {
    method: 'POST', token, key: 'sk-bad', body: { model: 'gpt-x', messages: [] }
  }), f.env, { fetcher: forged })
  assert.equal(relayed.status, 401)
  const parsed = JSON.parse(await relayed.text())
  assert.equal(parsed.error.code, 'unauthorized')
  assert.notEqual(parsed.error.source, 'aro-gateway')
})
