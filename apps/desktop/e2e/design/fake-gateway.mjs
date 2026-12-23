// A tiny stand-in for the `hermes serve` backend, just enough for the renderer to boot and show
// real shell/onboarding screens in a plain browser (design mode, `?gateway=3101`).
//
//   node e2e/design/fake-gateway.mjs [port]      (default 3101; GET /__calls lists every method seen)
//
// Honest scope: it answers JSON-RPC over /api/ws and REST under /api/* with small fixtures and
// answers anything it does not know with `{}` (recorded in /__calls so gaps are visible). It
// never talks to a model, a provider or the network.
import { createServer } from 'node:http'

import { WebSocketServer } from 'ws'

const PORT = Number(process.argv[2] ?? process.env.FAKE_GATEWAY_PORT ?? 3101)
const NOW = Math.floor(Date.now() / 1000)

/** state the specs can flip through POST /__state (e.g. { configured: false }) */
const state = { configured: false, approved: false, sessions: false, projects: false }

/** With `projects` on, two sessions belong to one folder project (sidebar project groups). */
const PROJECT_PATH = '/home/design/aro-web'
const projectCwd = () => (state.projects ? PROJECT_PATH : null)

/** Sidebar rows when `sessions` is on; fixed offsets from NOW keep the relative-time labels stable. */
const sessionRow = (id, title, preview, minutesAgo, messages, cwd = null) => ({
  id, title, preview, source: 'desktop', model: 'design-model', profile: 'default',
  started_at: NOW - minutesAgo * 60 - 600, last_active: NOW - minutesAgo * 60, ended_at: null, is_active: false,
  message_count: messages, tool_call_count: 2, input_tokens: 1200, output_tokens: 800, cwd
})
const sessions = () =>
  state.sessions
    ? [
        sessionRow('design-s1', 'Refactor the settings page', 'Split the settings router into one file per tab', 5, 12, projectCwd()),
        sessionRow('design-s2', 'Fix flaky upload test', 'The retry loop never awaited the second attempt', 90, 8, projectCwd()),
        sessionRow('design-s3', 'Draft release notes', 'Summarise the November changes for the changelog', 60 * 26, 4)
      ]
    : []
const slice = () => ({ sessions: sessions(), total: sessions().length })

const providers = [
  { id: 'design-oauth', name: 'Design Provider', flow: 'pkce', status: { logged_in: false } },
  { id: 'design-device', name: 'Device Sign-in', flow: 'device_code', status: { logged_in: false } }
]

const profile = { name: 'default', path: '~/.aro', is_default: true, model: null, provider: null }

const modelProviders = () => [
  {
    slug: 'design-provider',
    name: 'Design Provider',
    authenticated: true,
    is_current: true,
    models: ['design-model', 'design-model-mini', 'design-reasoner'],
    total_models: 3,
    pricing: {
      'design-model': { input: '$3.00', output: '$15.00', free: false },
      'design-model-mini': { input: 'free', output: 'free', free: true }
    },
    capabilities: { 'design-reasoner': { fast: false, reasoning: true } }
  },
  { slug: 'design-local', name: 'Local (design)', authenticated: true, models: ['local-7b'], total_models: 1 }
]

const modelOptions = () => ({ providers: modelProviders(), model: 'design-model', provider: 'design-provider' })

/** JSON-RPC method -> result. Functions receive params. */
const RPC = {
  'gateway.ping': () => ({ ok: true }),
  'profiles.list': () => ({ profiles: [profile], active: 'default' }),
  'session.list': () => ({ sessions: sessions(), next_cursor: null }),
  'setup.status': () => ({
    configured: state.configured,
    provider_configured: state.configured,
    ready: state.configured,
    inference_provider: state.configured ? 'design-provider' : undefined
  }),
  'setup.runtime_check': () => ({ ok: state.configured, provider: 'design-provider', model: 'design-model' }),
  'model.options': modelOptions,
  'pet.info': () => ({ enabled: false }),
  'wake.status': () => ({ enabled: false, running: false }),
  'session.active_list': () => ({ sessions: [] }),
  'projects.list': () => ({
    projects: state.projects
      ? [{ id: 'design-p1', name: 'aro-web', primary_path: PROJECT_PATH, folders: [{ path: PROJECT_PATH }] }]
      : []
  }),
  'projects.tree': () => ({ tree: [] }),
  'client.capabilities': () => ({}),
  'commands.catalog': () => ({ commands: [], categories: [] }),
  'config.get': () => ({ config: {} }),
  'free_tier.status': () => ({ has_guest: false, enabled: false, available: false, notice_pending: false }),
  'shared_metrics.status': () => ({ decided: true, enabled: false, send: false }),
  'plugins.manage': () => ({ plugins: [] }),
  'connectors.list': () => ({
    available: true,
    connectors: ['github', 'gmail'].map(connector => ({ connector, connected: true, enabled: true }))
  }),
  'vault.list': () => ({ items: [] }),
  'vault.sources': () => ({ sources: [] })
}

/** REST path (without query) -> body. */
const REST = {
  '/api/status': () => ({ version: 'design', gateway_running: true, active_sessions: 0 }),
  '/api/providers/oauth': () => ({ providers }),
  '/api/model/options': modelOptions,
  '/api/config': () => ({}),
  '/api/profiles': () => ({ profiles: [profile], active: 'default' }),
  '/api/profiles/active': () => ({ name: 'default' }),
  '/api/profiles/sessions': () => ({ sessions: sessions(), total: sessions().length, limit: 50, offset: 0 }),
  '/api/profiles/sessions/sidebar': () => ({ recents: slice(), cron: { sessions: [], total: 0 }, messaging: { sessions: [], total: 0 } }),
  '/api/model/info': () => ({ model: 'design-model', provider: 'design-provider' }),
  '/api/config/defaults': () => ({}),
  '/api/cron/jobs': () => [],
  '/api/audio/voice-live/status': () => ({ available: false }),
  '/api/model/auxiliary': () => ({ main: { model: 'design-model', provider: 'design-provider' }, tasks: [] }),
  '/api/model/moa': () => {
    const slot = { provider: 'design-provider', model: 'design-model' }
    const preset = { aggregator: slot, aggregator_temperature: 0.7, degraded_reference_policy: 'loud', enabled: false, reference_models: [], reference_temperature: 0.7, reference_timeout: null }

    return { default_preset: 'default', active_preset: 'default', presets: { default: preset }, ...preset }
  },
  '/api/mcp/servers': () => ({
    servers: ['context7', 'playwright'].map(name => ({ name, transport: 'stdio', command: name, args: [], url: null, enabled: true, tools: null }))
  }),
  '/api/skills': () => [],
  '/api/tools/toolsets': () => [],
  '/api/config/schema': () => ({ fields: {}, category_order: [] }),
  '/api/audio/elevenlabs/voices': () => ({ voices: [] }),
  '/api/tools/terminal/backends': () => ({ backends: [{ name: 'local', label: 'Local', active: true, status: 'ready' }] })
}

const calls = new Map()
const seen = (kind, name) => calls.set(`${kind} ${name}`, (calls.get(`${kind} ${name}`) ?? 0) + 1)

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`)

  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-headers', '*')
  res.setHeader('access-control-allow-methods', '*')

  if (req.method === 'OPTIONS') {
    res.writeHead(204).end()

    return
  }

  if (url.pathname === '/__calls') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(Object.fromEntries(calls), null, 2))

    return
  }

  if (url.pathname === '/__state' && req.method === 'POST') {
    let body = ''

    req.on('data', chunk => (body += chunk))
    req.on('end', () => {
      Object.assign(state, JSON.parse(body || '{}'))
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(state))
    })

    return
  }

  seen('REST', `${req.method} ${url.pathname}`)

  const start = url.pathname.match(/^\/api\/providers\/oauth\/([^/]+)\/start$/)
  const poll = url.pathname.match(/^\/api\/providers\/oauth\/([^/]+)\/poll\/([^/]+)$/)

  if (start) {
    const device = start[1] === 'design-device'

    res.writeHead(200, { 'content-type': 'application/json' }).end(
      JSON.stringify(
        device
          ? { flow: 'device_code', user_code: 'ABCD-1234', verification_url: `http://127.0.0.1:${PORT}/__verify`, poll_interval: 1, expires_in: 600, session_id: 'design-device-session' }
          : { flow: 'pkce', auth_url: `http://127.0.0.1:${PORT}/__auth`, expires_in: 600, session_id: 'design-pkce-session' }
      )
    )

    return
  }

  if (poll) {
    if (state.approved) {
      state.configured = true
    }

    res.writeHead(200, { 'content-type': 'application/json' }).end(
      JSON.stringify({ session_id: poll[2], status: state.approved ? 'approved' : 'pending', model: state.approved ? 'design-model' : null })
    )

    return
  }

  const handler = REST[url.pathname]

  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(handler ? handler() : {}))
})

const wss = new WebSocketServer({ server, path: '/api/ws' })

wss.on('connection', ws => {
  const event = (type, payload = {}) =>
    ws.send(JSON.stringify({ jsonrpc: '2.0', method: 'event', params: { type, payload } }))

  event('gateway.ready', { version: 'design', started_at: NOW })

  ws.on('message', raw => {
    let frame

    try {
      frame = JSON.parse(String(raw))
    } catch {
      return
    }

    if (frame.id === undefined || typeof frame.method !== 'string') {
      return
    }

    seen('RPC', frame.method)

    const handler = RPC[frame.method]

    ws.send(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result: handler ? handler(frame.params ?? {}) : {} }))
  })
})

server.listen(PORT, '127.0.0.1', () => console.log(`fake gateway on http://127.0.0.1:${PORT}`))
