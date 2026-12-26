/**
 * aro-gateway-client.ts
 *
 * Client communication layer between OLYQA Desktop and OLYQA Cloud Gateway (Cloudflare Worker).
 * Enforces BYOK key encapsulation: provider keys are passed per-request and NEVER persisted.
 * Redacts tokens and provider keys in any error or diagnostic trace.
 */

import { redactAuthSecrets } from './aro-firebase-auth'

export interface AroGatewayUsage {
  day_utc: string
  requests: { used: number; limit: number }
  ai: { used: number; limit: number }
}

export interface AroGatewayMe {
  subject: string
  mode: string
  managed_billing: boolean
}

export const ALLOWED_AI_ROUTES = new Set([
  '/v1/ai/openai/chat/completions',
  '/v1/ai/openai/responses',
  '/v1/ai/anthropic/messages'
])

/**
 * OLYQA cloud authentication tokens and BYOK keys must go ONLY to the
 * main-process configured Worker origin. Never trust a renderer-supplied
 * gateway URL, including apparently valid HTTPS URLs on attacker domains.
 */
export function assertTrustedAroGatewayOrigin(requestedUrl: string, configuredUrl?: string): string {
  const normalize = (input?: string): string => {
    if (!input || typeof input !== 'string') {
      throw new Error('Trusted OLYQA Cloud Gateway is not configured')
    }
    let url: URL

    try {
      url = new URL(input)
    } catch {
      throw new Error('Invalid OLYQA Cloud Gateway URL')
    }

    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      throw new Error('OLYQA Cloud Gateway requires a clean HTTPS origin')
    }

    return url.origin
  }

  const pinned = normalize(configuredUrl)

  if (normalize(requestedUrl) !== pinned) {
    throw new Error('OLYQA Cloud Gateway origin does not match the trusted configured origin')
  }

  return pinned
}

function cleanUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  const sub = path.replace(/^\/+/, '')

  return `${base}/${sub}`
}

/** Check readiness of the Cloudflare Worker and D1 binding. */
export async function checkGatewayReady(
  gatewayUrl: string,
  fetcher = fetch
): Promise<{ ok: boolean; status: string; ai: boolean }> {
  try {
    const res = await fetcher(cleanUrl(gatewayUrl, '/ready'), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(6000)
    })

    if (!res.ok) {
      return { ok: false, status: `HTTP_${res.status}`, ai: false }
    }

    const data = await res.json()

    return {
      ok: data?.status === 'ready',
      status: data?.status || 'unknown',
      ai: Boolean(data?.ai)
    }
  } catch (err: any) {
    return { ok: false, status: redactAuthSecrets(err?.message || 'unreachable'), ai: false }
  }
}

/** Fetch user identity and BYOK billing mode from gateway. */
export async function getGatewayMe(gatewayUrl: string, idToken: string, fetcher = fetch): Promise<AroGatewayMe> {
  if (!idToken) {
    throw new Error('Authentication required for gateway access')
  }

  const res = await fetcher(cleanUrl(gatewayUrl, '/v1/me'), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json'
    },
    redirect: 'error',
    signal: AbortSignal.timeout(8000)
  })

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const msg = errBody?.error?.message || `Gateway returned HTTP ${res.status}`
    throw new Error(redactAuthSecrets(msg))
  }

  return res.json()
}

/** Fetch daily request and AI call usage quotas from D1 through gateway. */
export async function getGatewayUsage(gatewayUrl: string, idToken: string, fetcher = fetch): Promise<AroGatewayUsage> {
  if (!idToken) {
    throw new Error('Authentication required for gateway access')
  }

  const res = await fetcher(cleanUrl(gatewayUrl, '/v1/usage'), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json'
    },
    redirect: 'error',
    signal: AbortSignal.timeout(8000)
  })

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const msg = errBody?.error?.message || `Gateway returned HTTP ${res.status}`
    throw new Error(redactAuthSecrets(msg))
  }

  return res.json()
}

/**
 * Forwards an AI request to the Cloudflare Gateway using the user's provider key.
 * Requires both valid OIDC ID token and user-provided model key.
 */
export async function callGatewayAi(
  gatewayUrl: string,
  idToken: string,
  providerKey: string,
  route: string,
  payload: Record<string, any>,
  fetcher = fetch,
  signal?: AbortSignal
): Promise<Response> {
  if (!ALLOWED_AI_ROUTES.has(route)) {
    throw new Error(`Route ${route} is not an authorized AI route on OLYQA Gateway`)
  }

  if (!idToken) {
    throw new Error('Authentication token required')
  }

  if (!providerKey) {
    throw new Error('Provider API key required for BYOK request')
  }

  const effectiveSignal = signal
    ? typeof (AbortSignal as any).any === 'function'
      ? (AbortSignal as any).any([signal, AbortSignal.timeout(60000)])
      : signal
    : AbortSignal.timeout(60000)

  const res = await fetcher(cleanUrl(gatewayUrl, route), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Aro-Provider-Key': providerKey,
      'Content-Type': 'application/json',
      Accept: payload?.stream === true ? 'text/event-stream' : 'application/json'
    },
    body: JSON.stringify(payload),
    redirect: 'error',
    signal: effectiveSignal
  })

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const msg = errBody?.error?.message || `AI call failed with HTTP ${res.status}`
    throw new Error(redactAuthSecrets(msg))
  }

  return res
}
