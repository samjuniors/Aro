/**
 * The real OLYQA Cloud Gateway handler (`services/aro-gateway/src/index.mjs`) served locally over
 * HTTPS for native e2e (ADR-0032 step 4). Nothing is deployed and nothing reaches Cloudflare or a
 * paid provider:
 *  - D1 is an in-memory SQLite database with the Worker's quota table.
 *  - ID tokens are RS256 JWTs signed by a key generated here; JWKS is served through the handler's
 *    injected fetcher.
 *  - The Cloudflare AI Gateway upstream is redirected to the local mock provider.
 *  - TLS uses a throwaway self-signed certificate (the worker trusts it through the provider's
 *    ssl_ca_cert; Electron main only checks the origin string).
 */

import { spawnSync } from 'node:child_process'
import { generateKeyPairSync, webcrypto } from 'node:crypto'
import fs from 'node:fs'
import https from 'node:https'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const GATEWAY_SOURCE = path.resolve(import.meta.dirname, '..', '..', '..', 'services', 'aro-gateway', 'src', 'index.mjs')
const UPSTREAM = 'https://gateway.ai.cloudflare.com/'
const ISSUER = 'https://idp.aro-e2e.local/test'
const AUDIENCE = 'aro-e2e'

export interface UpstreamCall {
  url: string
  authorization: string | null
}

export interface LocalAroGateway {
  origin: string
  certPath: string
  /** The local mock provider that upstream calls are redirected to. */
  setUpstream: (mockUrl: string) => void
  signIdToken: (subject?: string) => Promise<string>
  /** Requests that reached the gateway, with the Authorization they carried. */
  received: { path: string; authorization: string | null; providerKey: string | null }[]
  upstream: UpstreamCall[]
  aiCallsUsed: (subject?: string) => number
  close: () => Promise<void>
}

function openssl(): string {
  if (process.platform !== 'win32') return 'openssl'
  const execPath = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim() ?? ''
  const bundled = path.resolve(execPath, '..', '..', 'bin', 'openssl.exe')
  return fs.existsSync(bundled) ? bundled : 'openssl'
}

function selfSignedCert(dir: string): { key: string; cert: string; certPath: string } {
  const keyPath = path.join(dir, 'gw-key.pem')
  const certPath = path.join(dir, 'gw-cert.pem')
  const result = spawnSync(openssl(), [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=127.0.0.1',
    '-addext', 'subjectAltName=IP:127.0.0.1', '-addext', 'basicConstraints=critical,CA:TRUE',
    '-keyout', keyPath, '-out', certPath
  ], { encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`openssl failed: ${result.stderr || result.error}`)
  return { key: fs.readFileSync(keyPath, 'utf8'), cert: fs.readFileSync(certPath, 'utf8'), certPath }
}

export async function startLocalAroGateway(dir: string): Promise<LocalAroGateway> {
  const { handleRequest } = await import(pathToFileURL(GATEWAY_SOURCE).href)
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE usage_daily (subject TEXT NOT NULL, day_utc TEXT NOT NULL, scope TEXT NOT NULL,
    used INTEGER NOT NULL, PRIMARY KEY(subject, day_utc, scope)) WITHOUT ROWID;`)

  const signingKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = { ...signingKey.publicKey.export({ format: 'jwk' }), kid: 'e2e', alg: 'RS256', use: 'sig' }
  const jwksUrl = `${ISSUER}/jwks`
  const env = {
    ARO_DB: {
      prepare: (sql: string) => ({
        first: async () => db.prepare(sql).get(),
        bind: (...params: unknown[]) => ({ first: async () => db.prepare(sql).get(...(params as never[])) })
      })
    },
    JWT_ISSUER: ISSUER, JWT_AUDIENCE: AUDIENCE, JWT_JWKS_URL: jwksUrl,
    CF_ACCOUNT_ID: 'abcdef0123456789abcdef0123456789', CF_AI_GATEWAY_ID: 'aro', CF_AI_GATEWAY_TOKEN: 'cf-e2e',
    DAILY_REQUEST_LIMIT: '1000', DAILY_AI_LIMIT: '1000'
  }

  let mockUrl = ''
  const received: LocalAroGateway['received'] = []
  const upstream: UpstreamCall[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    if (url === jwksUrl) return Response.json({ keys: [jwk] })
    if (!url.startsWith(UPSTREAM) || !mockUrl) throw new Error(`unexpected upstream ${url}`)
    const headers = new Headers(init.headers)
    upstream.push({ url, authorization: headers.get('authorization') })
    // .../aro/openai/chat/completions -> {mock}/v1/chat/completions
    const route = url.slice(UPSTREAM.length).split('/').slice(4).join('/')
    return fetch(`${mockUrl}/v1/${route}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: init.body })
  }

  const { key, cert, certPath } = selfSignedCert(dir)
  const server = https.createServer({ key, cert }, async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    received.push({
      path: req.url ?? '',
      authorization: (req.headers.authorization as string) ?? null,
      providerKey: (req.headers['x-aro-provider-key'] as string) ?? null
    })
    const response: Response = await handleRequest(new Request(`https://127.0.0.1${req.url}`, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
      // @ts-expect-error Node fetch requires duplex for streamed bodies
      duplex: 'half'
    }), env, { fetcher })
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()))
    if (response.body) {
      for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) res.write(part)
    }
    res.end()
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as { port: number }).port

  async function signIdToken(subject = 'e2e-user'): Promise<string> {
    const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const now = Math.floor(Date.now() / 1000)
    const input = `${b64({ alg: 'RS256', kid: 'e2e', typ: 'JWT' })}.${b64({ iss: ISSUER, aud: AUDIENCE, sub: subject, iat: now - 10, exp: now + 3600 })}`
    const importKey = await webcrypto.subtle.importKey('jwk', signingKey.privateKey.export({ format: 'jwk' }),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
    const signature = await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5', importKey, new TextEncoder().encode(input))
    return `${input}.${Buffer.from(signature).toString('base64url')}`
  }

  return {
    origin: `https://127.0.0.1:${port}`,
    certPath,
    setUpstream: url => { mockUrl = url },
    signIdToken,
    received,
    upstream,
    aiCallsUsed: (subject = 'e2e-user') =>
      Number((db.prepare("SELECT used FROM usage_daily WHERE subject = ? AND scope = 'ai'").get(subject) as { used?: number } | undefined)?.used ?? 0),
    close: () => new Promise<void>(resolve => server.close(() => resolve()))
  }
}
