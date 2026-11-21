# ADR-0030: Aro Cloud Gateway and safe retirement of Hermes Gateway

- **Status:** Proposed; cloud implementation present on isolated review branch, desktop cutover NOT complete
- **Date:** 2026-11-21
- **Supersedes:** No prior architecture decision; extends ADR-0028
- **Ownership:** Aro / samjuniors

## Decision

Aro owns its gateway boundary. Cloud request routing, identity checks, and tenant quotas run on Cloudflare Workers + D1 in `services/aro-gateway/`, with an optional Cloudflare AI Gateway hop. The cloud runtime neither owns nor executes local user tools, skills, browser automation, project files, or terminal commands. Provider credentials remain user-owned (BYOK); users can continue to call providers locally without cloud forwarding. No Nous login, Hermes Gateway service, dedicated hardware, or VPS is a precondition for the **cloud Worker**.

The **local agent runtime** belongs to Aro's Electron main process and Python agent backend. `AroRuntimeSupervisor` already launches `python -u -m tui_gateway.entry` over stdio JSON-RPC, without HTTP or `hermes serve`. Reuse that contract; do not remove session, skill, MCP, computer-use, approval, streaming, or SQLite functionality while swapping transports.

**Cloud gateway is not a drop-in replacement for desktop's Hermes-compatible local REST/WebSocket endpoint.** It has no `/api/config`, `/api/ws`, `/api/sessions`, filesystem, local-worker lifecycle or server→desktop approval RPCs. Routing those calls to Cloudflare would be incorrect and unsafe.

## Current verified AroMain status

- Local default: `resolveAroRuntimeTransportMode()` in `apps/desktop/electron/aro-runtime-adapter.ts` defaults to `hermes-serve` unless `ARO_RUNTIME_TRANSPORT=direct-stdio` is explicitly selected.
- Renderer default: `$preferredLocalTransport` in `apps/desktop/src/adapters/runtime.ts` is initialized as `hermes-serve`. The renderer has a direct stdio RPC adapter, but existing `src/api/config.ts`, `src/app/gateway/` and desktop `electron/main.ts` still use `/api/*` and HTTP/WebSocket.
- `electron/main.ts` still invokes `startHermes()` to spawn a primary and additional local backend process; the remote connection code also supports Hermes HTTP cookies/tickets.
- ADR-0028's Stage 4 Windows acceptance gates explicitly remain a prerequisite to default cutover. Preserve fallback while completing parity; do not delete gateway source or switch defaults early.

## Migration execution order

1. **Cloud service foundation (this PR):** identity validation, tenant quotas, BYOK forwarding, no-wholesale billing guard, logging opt-out, D1 schema, tests, and deployment instructions. Scope deliberately excludes device remote execution.
2. **User authentication:** implement native Aro account sign-in via external system browser and OAuth 2.0/OIDC Authorization Code + PKCE, encrypted OS-backed token storage, expiry/refresh, sign-out/revocation, multi-user profile isolation, and safe handling of offline sessions. Do not embed provider keys in renderer URLs or store them on the Worker.
3. **Optional cloud routing:** explicitly opt-in per profile and provider. Run cloud calls from a controlled desktop backend capability; maintain direct-to-provider BYOK as default and never silently route sensitive prompts through cloud. Validate streaming, timeouts, cancellation, provider billing attribution and 'no retry on uncertain POST'.
4. **Hermes-local compatibility inventory:** measure real desktop consumers of `/api/*` and `/api/ws` (config reads/writes, sessions, models, tools, skills install/remove, browser control, file transfers, approvals, profile switching, update/restore). Assign an Aro IPC/stdio equivalent for each; preserve route identity and durable session IDs.
5. **Parity tests:** Windows Electron E2E with **`hermes serve` intentionally unavailable**, exercise actual streaming, multi-profile A→B→A, provider setup, skills install/list/remove, MCP, browser, computer-use approvals, graceful cancel, background job resume, crash/restart, config round-trip and a clean installer. If any fail, do not switch the default.
6. **Cutover:** make `direct-stdio` the default for local desktop **only after all tests pass**. Keep explicit compatibility transport behind a temporary migration flag for user-data recovery. Continue accepting existing configs and profiles.
7. **Removal:** remove old `hermes serve` process launching, outdated Hermes Cloud account and billing UI, old Gateway-branded assets, and dead Python gateway paths **only after static import + runtime feature audits** show no active consumers. Preserve third-party license/NOTICE attributions and any intentional Hermes model-provider adapter if selected by the user. Remote messaging gateways can remain separate opt-in plugins; deleting them unconditionally is not part of cloud-gateway work.

## Release and operational holds

- Owner must configure Cloudflare D1, AI Gateway, an OIDC provider, and an API token securely. They were not provisioned by this code change.
- Worker is locally tested, but **not deployed or live-user load tested**. Cloudflare free tier limits and OIDC provider quotas constrain scale.
- Aro desktop has **not** yet been switched to consume the Worker or migrated entirely off `hermes serve`.
- Respect `AI Gateway Run` token's account-wide permissions, send `cf-aig-no-wholesale: true`, keep `byok_only: true`, and disable prompt logging. Aro must never silently pay provider inference on behalf of BYOK users.
- Never log OIDC access tokens, provider keys, response bodies or prompts in application events, analytics, or error logs.
- This ADR's cloud code must not be represented as a verified full Hermes Gateway replacement until all release gates above are complete.
