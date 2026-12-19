# OLYQA Cloud Gateway — Cloudflare Worker (BYOK)

An **OLYQA-owned**, serverless multi-user AI gateway. No Hermes Gateway process, Nous subscription, VPS, dedicated hardware, or self-hosted server is required for this service. This is the **cloud inference/control-plane ingress**, not a replacement for OLYQA's on-device agent runtime and desktop JSON-RPC transport.

## Current functionality

- Verifies signed **RS256 OIDC ID tokens** (signature, issuer, audience, expiry, not-before, subject); no shared hard-coded public API key.
- D1-backed **atomic** request and AI-call quotas by user and UTC day; rejects requests when limits are reached; fails closed when DB is unavailable.
- Strict allowlisted AI routes with optional streaming: OpenAI Chat Completions, OpenAI Responses, and Anthropic Messages. Other providers continue to work directly from OLYQA on the user's own computer.
- Uses **each user's own provider key per request** (`X-Aro-Provider-Key`); neither provider keys nor message prompts are persisted in D1. No Cloudflare managed-model billing is enabled by this Worker.
- Routes to a dedicated **Cloudflare AI Gateway** with authentication and explicit `cf-aig-no-wholesale: true` to prevent Cloudflare Unified Billing fallback. Disables AI Gateway log collection for every forwarded request.
- No generic proxy, URL injection, arbitrary HTTP methods, browser CORS wildcard, server-side tool execution, or ability for the cloud service to control a user's device.
- Rate limits and API route tests use real SQLite and locally generated signing keys; no real provider credentials used in tests.

## Requirements and owner setup

A Cloudflare account (free tier works within quotas), a Cloudflare AI Gateway, a D1 database, and an OIDC identity provider (example: Firebase Authentication). You must configure these **once**. OLYQA's native OAuth PKCE/login flow and direct-stdio desktop cutover are **separate work**; adding this service alone does not make the OLYQA desktop consume it or eliminate all `hermes serve` compatibility calls.

1. In Cloudflare, create a **dedicated account** for this gateway if possible, so an `AI Gateway Run` token has limited account-wide blast radius. Create an AI Gateway named `olyqa` with **Authenticated Gateway** ON, **Require provider credentials** ON (`byok_only: true`), and **Logs OFF**. Do not configure Cloudflare Unified Billing for the OLYQA free beta. API tokens with `AI Gateway Run` are **account-scoped**, not restricted to a single AI Gateway.
2. Configure an OIDC issuer for user logins (e.g. Firebase Auth). Enable a secure native-client authorization flow (system browser, PKCE, no embedded credentials) before exposing authenticated endpoints in OLYQA Desktop. Set `JWT_ISSUER`, `JWT_AUDIENCE`, and `JWT_JWKS_URL` to match its **ID token** claim values and published signing keys. For Firebase, use `https://securetoken.google.com/<PROJECT_ID>` as issuer, `<PROJECT_ID>` as audience, and its public JWKS URL in the example config. **Never** accept tokens from arbitrary issuers or use an unverifiable signing key.
3. From this folder, run:

   ```sh
   npm install
   npx wrangler login
   npx wrangler d1 create aro-cloud-gateway
   cp wrangler.example.jsonc wrangler.jsonc
   ```

   Insert your D1 database UUID, Cloudflare account ID, AI Gateway name, and OIDC values in `wrangler.jsonc`. That file is intentionally gitignored; do not commit your live configuration or tokens.

4. Create a dedicated Cloudflare API token with **AI Gateway Run**, and store it ONLY as a Worker secret (do not place the token in `wrangler.jsonc`, renderer code, GitHub, or a screenshot):

   ```sh
   npx wrangler secret put CF_AI_GATEWAY_TOKEN --config wrangler.jsonc
   npm run migrate:remote
   npm run deploy
   ```

5. Check `https://<assigned-worker>.workers.dev/ready`. It returns `status:ready` and `ai:true` when configuration and D1 are available. A successful health check **does not** prove production login/provider/desktop end-to-end compatibility; perform the checks below before rollout.

## Firebase Aro1 configuration (prepared, not deployed)

Firebase project display name: **Aro1**. Its actual Project ID is **`aro1-e35ac`** (these values are different). For this Firebase project, the Worker must validate a **Firebase Authentication ID token**, not a raw Google OAuth ID token:

```json
{
  "JWT_ISSUER": "https://securetoken.google.com/aro1-e35ac",
  "JWT_AUDIENCE": "aro1-e35ac",
  "JWT_JWKS_URL": "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
}
```

These are public configuration values, not private credentials. Place them under `vars` in the **gitignored** `wrangler.jsonc`, retaining your existing D1 database UUID, Cloudflare Account ID, and `CF_AI_GATEWAY_ID: aro`. The actual Cloudflare gateway token must stay out of `wrangler.jsonc`, the desktop renderer, and GitHub.

Before any deployment:

```sh
npm test
npm run verify:config
node scripts/verify-config.mjs wrangler.jsonc aro1-e35ac
```

The preflight rejects placeholders, invalid D1/account bindings, inconsistent Firebase issuer/audience/JWKS, and accidental plaintext gateway secrets. `npm run deploy` now runs this local preflight automatically, **but passing the check does not prove the Worker secret exists or that real Firebase sign-in works**.

The project itself exists on Firebase's **Spark free plan**, but owning a Firebase project does not enable authentication automatically. In [Aro1 Firebase Console](https://console.firebase.google.com/project/aro1-e35ac/authentication/providers), go to **Authentication → Get started (if shown) → Sign-in method → Google → Enable**, select the project support email, then save. Also register a Firebase Web app only when the desktop authentication design requires it; the web app's public Firebase config can be added later.

For Windows desktop, the login flow must open the **system browser**, use OAuth authorization code + PKCE as appropriate, and securely exchange credentials for a **Firebase ID token** before calling the Worker. Do not treat a bare Google ID token as a Firebase token, embed OAuth secrets in Electron, or place refresh tokens in JavaScript-accessible renderer storage. Google sign-in and the OLYQA desktop login are not yet verified.

**Deployment hold:** creating a Cloudflare Worker secret via `wrangler secret put` may deploy a new Worker version. Do not run it or `npm run deploy` until the owner explicitly authorizes a preview deployment. This example has not performed any live deployment.

## API

| Method | Route | Authentication | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | Worker liveness only |
| GET | `/ready` | Public | D1/config readiness (no secrets) |
| GET | `/v1/me` | `Authorization: Bearer <OIDC_ID_TOKEN>` | Identity and BYOK mode |
| GET | `/v1/usage` | Same | Daily request/AI call counts |
| POST | `/v1/ai/openai/chat/completions` | OIDC token **and** `X-Aro-Provider-Key` | OpenAI-compatible chat |
| POST | `/v1/ai/openai/responses` | Same | OpenAI Responses API |
| POST | `/v1/ai/anthropic/messages` | Same | Anthropic Messages API |
| POST | `/v1/ai/anthropic/v1/messages` | Same | Same route, as an Anthropic SDK builds it from `base_url = {gw}/v1/ai/anthropic` |

OpenAI SDKs work with `base_url = {gw}/v1/ai/openai` and the ID token as `api_key`; Anthropic SDKs with `base_url = {gw}/v1/ai/anthropic` and the ID token as `auth_token`. Anthropic `anthropic-beta` flags are forwarded when they are a comma-separated list of lowercase flag names (max 512 chars); anything else is rejected with 400 before reaching the provider.

Requests must be JSON (max 1 MiB), specify a model, and use TLS. Missing/invalid tokens are rejected. AI calls, including malformed attempts after successful authentication, count toward both the global per-user request quota and AI quota. `429` indicates a quota was reached; `503` indicates an unavailable dependency or configuration. POSTs must **not** be retried blindly: an upstream provider may already have processed an uncertain request.

Example after authenticating with your OIDC provider and obtaining your **own** provider key:

```sh
curl -X POST 'https://YOUR-WORKER.workers.dev/v1/ai/openai/chat/completions' \
  -H "Authorization: Bearer $ARO_ID_TOKEN" \
  -H "X-Aro-Provider-Key: $OPENAI_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"model":"YOUR_MODEL","messages":[{"role":"user","content":"Hello"}]}'
```

**Privacy:** Cloudflare Workers temporarily process user messages and provider keys to relay the request. This is not end-to-end encryption from the desktop to the AI provider. OLYQA's *local* BYOK provider integration should remain the default for users who do not opt into cloud routing. Configure AI Gateway log collection OFF (the Worker also sends per-request opt-out headers). Review applicable Cloudflare/provider data retention policies before launch.

**Costs:** The Worker/D1 free tiers have real resource and daily limits; traffic beyond those limits can fail or require a paid plan. BYOK users pay their own model providers. Do not promise unlimited free requests, guaranteed capacity, or free managed model inference.

## Local checks

```sh
npm test
npm run dev          # after copying/configuring wrangler.jsonc and applying local D1 migrations
npm run migrate:local
```

CI uses Node 22+ built-in test runner and SQLite; this verifies signature validation, D1 quota SQL semantics, provider routing, and secret stripping without contacting real AI services. Before exposing to real users: run `wrangler dev` with a real OIDC test project, validate two identities in separate sessions, a streaming provider call with test credentials, Cloudflare Worker limits/CPU budget, D1 usage, rate limiting against abusive clients, and the OLYQA desktop Windows E2E suite.

## OLYQA desktop preview configuration — main process only

The Electron authentication implementation is now in the **draft PR**, but it is not a completed sign-in product UI and has not passed live Google consent or Windows installed-app testing.

For a **private Windows preview**, supply these *public identifiers* and the trusted Cloudflare Worker URL to the **Electron main process** through its launch environment or a future protected application configuration. Never put the Cloudflare AI Gateway Run secret or AI provider keys in these variables.

| Variable | Value | Notes |
| --- | --- | --- |
| `ARO_FIREBASE_API_KEY` | Firebase Aro1 Web API key | Public client identifier; read from Firebase Project Settings |
| `ARO_GOOGLE_OAUTH_DESKTOP_CLIENT_ID` | Google OAuth client ID of type **Desktop application** | Create and configure through Google Cloud OAuth Clients |
| `ARO_CLOUD_GATEWAY_URL` | `https://<actual-OLYQA-Worker-host>.workers.dev` | Set **only after an owner-approved preview Worker deployment**; the main process pins this exact HTTPS origin |

The preview is **fail closed by default**: no `ARO_CLOUD_GATEWAY_URL` means no OLYQA Cloud IPC request can forward credentials. Renderer-supplied URLs that differ from the configured HTTPS origin, include user info, query strings, fragments or extra paths are rejected. Cross-origin HTTP redirects are blocked. The Firebase project ID and issuer are pinned to `aro1-e35ac`; only public Google/Firebase client identifiers can be overridden in the renderer login call.

**Important:** The Google OAuth authorization-code flow uses the system browser and the 127.0.0.1 loopback callback. Both `ARO_FIREBASE_API_KEY` and `ARO_GOOGLE_OAUTH_DESKTOP_CLIENT_ID` must be configured before login can start. Electron's strict OS-encrypted account store intentionally ignores the app's older plaintext Gateway-secret preference; environments without OS encryption cannot persist Firebase sessions.

The underlying preload API is wired, but a user-facing OLYQA Settings sign-in button, proper streaming IPC, live Google consent, signed token verification at the gateway, profile/cancel/restart behavior and installed-app Windows E2E remain release gates. Do not merge, deploy or promise a usable login based only on unit tests.

## Removing the remaining Hermes Gateway dependency

**Do not delete `gateway/`, `tui_gateway/`, or `aro_cli/web_server*` just because this cloud Worker exists.** As of AroMain on 2026-11-21, OLYQA's Python local engine has a direct stdio path (`tui_gateway.entry` via `AroRuntimeSupervisor`), but desktop REST and WebSocket flows still default to the `hermes serve` compatibility transport. See [`docs/adr/0030-aro-cloud-gateway-hermes-retirement.md`](../../docs/adr/0030-aro-cloud-gateway-hermes-retirement.md) for the exact removal gates and contracts. Rename/restructure the on-device transport only once all frontend calls have been migrated and tested.

Official docs: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [AI Gateway Auth](https://developers.cloudflare.com/ai-gateway/configuration/authentication/), [AI Gateway BYOK-only policy](https://developers.cloudflare.com/ai-gateway/features/unified-billing/), [AI Gateway logging](https://developers.cloudflare.com/ai-gateway/observability/logging/), [D1 migrations](https://developers.cloudflare.com/d1/best-practices/local-development/).
