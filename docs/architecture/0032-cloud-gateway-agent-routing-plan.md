# ADR-0032 (proposed): routing agent model calls through the OLYQA Cloud Gateway

- **Status:** Proposed plan, not implemented. Builds on ADR-0030 step 3 ("optional cloud routing") and PR #51 (native boot).
- **Date:** 2026-11-27

## Problem

The OLYQA Cloud Gateway (`services/aro-gateway`, merged in PR #46) is never used by the agent. The
local stdio worker calls the configured provider directly. The desktop only calls the gateway from
the Settings panel (`/ready`, `/v1/me`, `/v1/usage`) and through a renderer streaming IPC
(`aro-auth-ipc.ts` → `callGatewayAi`) that no chat path uses.

## Ground rules (ADR-0030 step 3, unchanged)

1. Opt-in **per profile and per provider**. Direct-to-provider BYOK stays the default.
2. Never re-route a prompt silently. If the gateway is chosen and unavailable, the turn fails
   visibly; it never falls back to direct, and direct never falls back to the gateway.
3. The cloud cannot reach the device: tools still run locally, approvals stay local.
4. Credentials: the Firebase refresh token stays in Electron main (`safeStorage`); provider keys stay
   where they are today (the profile's `.env`). Nothing new reaches the renderer.
5. Do not blindly retry an uncertain POST (double quota and double provider billing).

## What already exists (verified in code)

| Need | Existing piece |
| --- | --- |
| Signed-in session per profile, refreshed | `electron/aro-auth-ipc.ts` `ensureFreshSession(profileKey)`, `aro-firebase-auth.ts` |
| Gateway contract | `POST {gw}/v1/ai/openai/chat/completions`, `/v1/ai/openai/responses`, `/v1/ai/anthropic/messages`; `Authorization: Bearer <Firebase ID token>`, `X-Aro-Provider-Key: <user key>` |
| Agent sends custom headers per provider | `agent/agent_init.py` `_apply_openai_header_policy` (`model.default_headers`, custom-provider `extra_headers`) |
| Short-lived credential refresh on 401 + client rebuild | `agent/turn_recovery.py` `_refresh_credentials_after_401` (Copilot, Codex, Nous, Vertex pattern) |
| Worker ↔ Electron request channel | JSON-RPC server requests through `AroRuntimeSupervisor` (used for approvals) |

## Options

**A. Static headers in config (rejected).** Put the ID token in `extra_headers`. The token expires
after one hour, would be written to disk, and every profile would need rewriting on refresh.

**B. Local loopback auth proxy in Electron main.** Worker `base_url` points at `127.0.0.1:<port>`;
main adds `Authorization` and forwards to the gateway. Keeps the token in main, but it reintroduces a
local HTTP server (the thing PR #51 retires), needs its own auth against other local processes, and
puts a second streaming hop in the hot path.

**C. Gateway as a provider; token fetched from main on demand (recommended).**
- A new provider entry, e.g. `aro-cloud` (a `plugins/model-providers/` entry, not core), with
  `base_url = {gw}/v1/ai/openai` for OpenAI-compatible models.
- The OpenAI SDK already sends `Authorization: Bearer <api_key>`, so the **ID token is the client's
  api_key**; `X-Aro-Provider-Key` comes from the profile's existing provider key as a default header.
- The worker gets the ID token by asking Electron main over the existing stdio channel: a new
  worker→client request `aro.cloud.id_token {profile}` that the **supervisor answers in main**
  (it never reaches the renderer) from `ensureFreshSession(profile)`.
- Expiry: fetch at client build; on 401, `_refresh_credentials_after_401` gets a new `aro-cloud`
  branch that re-requests the token and rebuilds the client once, like Copilot.
- No new server, no token on disk in the worker, tools and approvals unchanged.

## Recommendation: Option C, in four steps

1. **Contract and gateway alignment.** *Done 2026-11-27:* alias `/v1/ai/anthropic/v1/messages` and validated `anthropic-beta` forwarding; verified with the pinned `openai` 2.24.0 (chat + Responses) and `anthropic` 0.87.0 SDKs against the real handler (ID token as `api_key` / `auth_token`; only the user's provider key reaches upstream).
   - Anthropic: the SDK appends `/v1/messages` to `base_url`, but the gateway serves
     `/v1/ai/anthropic/messages`. Add a gateway alias `/v1/ai/anthropic/v1/messages` (gateway tests
     cover it), or keep Anthropic on direct for the first slice.
   - Decide the gateway's `Authorization` for Anthropic: the SDK's `auth_token` parameter sends
     `Authorization: Bearer`, which matches; `x-api-key` must not carry the ID token.
2. **Token bridge (Electron main + supervisor).** *Done 2026-11-27:* `aro.cloud.id_token` answered in main for the worker's own profile, with the trusted gateway origin; not offered when `ARO_CLOUD_GATEWAY_URL` is unset. Supervisor intercepts `aro.cloud.id_token`
   server requests and answers from `ensureFreshSession(profile)`; not-signed-in returns a typed
   error the turn surfaces as "Sign in to OLYQA Cloud to use this model". Unit tests on the supervisor
   (fake child) and on main's handler.
3. **Provider + refresh (Python).** *Done 2026-11-27 (OpenAI-compatible only):* `plugins/model-providers/aro-cloud`. Implemented in the client's httpx auth hook instead of a core `turn_recovery` branch: token + key attached only to the trusted origin; one resend after a 401 (the gateway rejects before spending quota); SDK retries off. **Still open:** the agent loop's own `api_max_retries` can resend after a timeout/5xx — decide a per-provider policy before beta. `aro-cloud` model-provider plugin (base URL from config, models
   listed from the user's real provider via the gateway or a static allowlist), 401 refresh branch,
   and a retry policy: retry only connection failures before any request bytes are sent; a read
   timeout or mid-stream drop is a visible error, not a retry (rule 5).
4. **Settings UX + e2e.** *E2E done 2026-11-27* (`apps/desktop/e2e/aro-cloud-gateway-chat.spec.ts`, opt-in): the real Worker handler served locally over HTTPS in front of the mock provider (upstream redirected by the handler's injected fetcher, so no Worker change); a signed-in turn goes through the gateway with the ID token and the user's own key, the provider sees only the key, quota counts the calls; signed out → visible error, no key sent, provider never called. **Open:** the signed-out card reads "rejected your API key" — needs a sign-in-specific error reason and copy. Settings toggle not started. Per-profile toggle "Route this provider through OLYQA Cloud" in the existing
   OLYQA Cloud Gateway settings section, off by default, showing sign-in state and daily usage.
   Native e2e with a **local** gateway: `wrangler dev` with local D1, a locally generated JWKS/issuer,
   and the upstream pointed at the existing mock provider (needs a dev-only upstream override in the
   Worker, rejected outside `wrangler dev`). Asserts: request reaches the mock through the gateway,
   quota row increments, a tool call still runs locally with approval, 401 refresh rebuilds the
   client, gateway down → visible error and no direct fallback.

## Not covered by this plan (owner actions)

- Deploying the Worker, creating the Cloudflare AI Gateway token, enabling Firebase Google sign-in,
  and a Google OAuth desktop client ID. Live verification needs these; see `services/aro-gateway/README.md`.

## Risks and open questions

- **Privacy:** prompts transit Cloudflare (no end-to-end encryption). The toggle copy must say so.
- **Quota:** an agent turn with tools makes several model calls; the default daily AI-call limit may be
  too low for agent work. Decide limits before beta.
- **Renderer key exposure (existing):** `aro-auth-ipc.ts` accepts `providerKey` from the renderer for
  its streaming IPC. Option C does not need that path; consider removing it.
- **Body size:** the gateway caps requests at 1 MiB. Agent turns with long history, many tools or images can exceed it; decide a limit (or compression policy) before step 3.
- **Which providers:** only OpenAI-compatible and Anthropic routes exist. Gemini, Ollama and local
  models stay direct.
