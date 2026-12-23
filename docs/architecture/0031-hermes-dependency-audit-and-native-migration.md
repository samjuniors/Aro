# ADR-0031: Hermes Dependency Audit and Native OLYQA Runtime Migration

- **Status:** Approved / In Progress
- **Date:** 2026-11-21
- **Supersedes / Extends:** ADR-0028 (OLYQA Independent Runtime and Billing), ADR-0030 (OLYQA Cloud Gateway and Hermes Retirement)
- **Author:** OLYQA Architecture Team / samjuniors

---

## 1. Executive Summary

OLYQA is an independent agent product. While Hermes is retained as a legacy/optional backend provider and CLI engine, OLYQA Desktop must not require Hermes Gateway (`hermes serve`), Nous Authentication, or Nous Billing for its primary desktop, cloud, or offline workflows.

This audit maps:
1. All current Hermes-compatible HTTP/REST/WebSocket consumers across the desktop app.
2. Existing OLYQA direct-stdio capabilities (`python -u -m tui_gateway.entry`).
3. Exact functional mapping between `/api/*` REST endpoints and stdio JSON-RPC 2.0 methods.
4. Functionality that would fail if `hermes serve` were completely disabled.
5. All legacy Nous services, portal, telemetry, or billing touchpoints.
6. External skill discovery dependencies and the path to an independent OLYQA skills catalog.
7. Data migration, profile isolation, and backward compatibility requirements.

---

## 2. Inventory of Hermes-Compatible HTTP/REST & WebSocket Consumers

Currently, OLYQA Desktop connects to the agent runtime via two main paths:
- **WebSocket (`/api/ws`)**: Managed by `JsonRpcGatewayClient` in `apps/desktop/src/api/client.ts` via `HermesGateway`. Used for interactive agent sessions, prompt streaming, turn execution, tool progress, and approvals.
- **REST (`/api/*`)**: Managed by `hermesApi<T>()` in `apps/desktop/src/api/client.ts` routing through Electron main IPC `'hermes:api'` to a locally running FastAPI server (`hermes serve`).

### Consumer Breakdown by Area

| Surface / Module | Consumer Files | Endpoints / Protocols | Current Hermes Dependency |
|---|---|---|---|
| **Chat & Streaming** | `src/app/chat/`, `src/store/composer-queue.ts`, `src/store/gateway.ts` | `/api/ws` (methods: `prompt.submit`, `prompt.cancel`, `session.interrupt`) | Expects WebSocket connection to `hermes serve` or direct stdio worker. |
| **Approvals & YOLO** | `src/aro/live.tsx`, `src/lib/yolo-session.ts`, `src/app/chat/composer/approval-mode-pill.tsx` | `/api/ws` (methods: `session.approve`, `session.yolo`, `config.set`) | Needs interactive bidirectional server-request IPC. |
| **Session Persistence** | `src/api/sessions.ts`, `src/store/session.ts` | `/api/sessions`, `/api/sessions/:id`, `/api/sessions/:id/messages` | Reads/writes `state.db` SQLite database via FastAPI REST. |
| **Configuration** | `src/api/config.ts`, `src/app/settings/` | `/api/config`, `/api/config/env` | Reads/writes `~/.aro/config.yaml` and `.env` via FastAPI. |
| **Model / Provider BYOK** | `src/api/models.ts`, `src/components/model-picker.tsx` | `/api/models`, `/api/models/options` | Queries available providers (Anthropic, OpenAI, OpenRouter, Ollama, etc.). |
| **Profiles Management** | `src/api/profiles.ts`, `src/store/profile.ts` | `/api/profiles` | Multi-profile switching and profile configuration. |
| **Skills System** | `src/api/skills.ts`, `src/app/capabilities/skills/` | `/api/skills`, `/api/skills/install`, `/api/skills/uninstall` | REST routes managing skill installation and discovery. |
| **Toolsets & MCP** | `src/api/toolsets.ts`, `src/api/mcp.ts` | `/api/toolsets`, `/api/mcp`, `reload.mcp` | Enabling/disabling tools, configuring MCP servers. |
| **Cron & Background** | `src/api/cron.ts`, `src/app/capabilities/cron/` | `/api/cron` | Scheduled cron jobs in `state.db`. |
| **Diagnostics & System** | `src/api/system.ts` | `/api/status`, `/api/system` | Health checks and system information. |

---

## 3. Existing OLYQA Direct-Stdio Capabilities

OLYQA already possesses a fully functional, headless direct-stdio architecture that bypasses `hermes serve` entirely:

1. **Child Process (`python -u -m tui_gateway.entry`)**:
   - Implements JSON-RPC 2.0 over standard input and standard output.
   - Provides full agent loop, model reasoning, tools execution, MCP client, browser automation, approvals, subagents, and SQLite persistence.
   - Requires zero open network ports (no HTTP, no WebSocket).
2. **Main-Process Supervisor (`AroRuntimeSupervisor`)**:
   - Location: `apps/desktop/electron/aro-runtime-supervisor.ts`.
   - Manages child process lifecycle, environment variables (`ARO_RUNTIME_TRANSPORT`, `HERMES_DESKTOP=1`, `PYTHONUNBUFFERED=1`), crash detection, and bounded restart backoff.
   - Emits IPC events: `aro:runtime:event`, `aro:runtime:server-request`, `aro:runtime:status-changed`.
3. **IPC Bridge (`registerAroRuntimeIpc`)**:
   - Location: `apps/desktop/electron/aro-runtime-ipc.ts`.
   - Handles `aro:runtime:start`, `aro:runtime:stop`, `aro:runtime:restart`, `aro:runtime:diagnostics`, `aro:runtime:request`, `aro:runtime:respond`, `aro:runtime:getTransportMode`, `aro:runtime:setTransportMode`.
4. **Preload Exposure**:
   - Location: `apps/desktop/electron/preload.ts`.
   - Safely exposes `window.aroDesktop.aroRuntime` and `window.hermesDesktop.aroRuntime` via `contextBridge`.
5. **Renderer Adapter**:
   - Location: `apps/desktop/src/adapters/runtime.ts`.
   - Contains `createDirectStdioRuntimeAdapter()` implementing `AroRuntimeAdapter`.

---

## 4. Native Stdio Contract Parity: Verified Mappings vs Pending Work

This table distinguishes **source-level method mapping** from **runtime acceptance**.
The repository has not yet passed installed-Windows gateway-free E2E. Native
REST requests fail closed when a route has no compatible RPC or result shape.

| Desktop REST route | Stdio method / status | Notes |
|---|---|---|
| `GET /api/config` | `config.get(key=full)` — implemented | Normalize the model object to REST scalar form. Defaults/schema, raw-config reads and config writes are not yet supported. |
| `GET /api/model/options` | `model.options` — implemented | Shared model inventory payload; preserves refresh, explicit and unconfigured flags. |
| `GET /api/model/info` | `config.get(key=provider)` — partial | Returns model/provider identity only; optional context-window metadata is not yet implemented. |
| `POST /api/model/set` | **Blocked** | REST applies safe provider/model assignment and cost confirmation; keyed `config.set` is not equivalent. |
| `GET /api/sessions` | `session.list` — provisional | Pagination, filtering, total count and render DTO equivalence still need integration tests. |
| `GET /api/sessions/:id` and `/messages` | `session.history` — provisional | Session history payload/page semantics need acceptance tests. |
| `POST /api/sessions/:id/resume` | `session.resume` — provisional | Ensure identifiers and event subscription contracts match. |
| `DELETE /api/sessions/:id` | `session.delete` — provisional | Exact success/error DTO shape not yet verified. |
| `GET /api/profiles` | `profiles.list` — provisional | Profile response shape and cross-profile routing remain to be tested. |
| `POST /api/profiles` | `profiles.create` — provisional | Profile-create RPC exists; REST DTO and edge cases need tests. |
| `GET /api/skills` | `desktop.skills.list` — implemented | Detailed rows, enabled state, provenance and activity. Legacy `skills.manage(list)` returns a category map and is not equivalent. |
| `PUT /api/skills/toggle` | `desktop.skills.toggle` — implemented | Strict enabled flag, profile scope, essential-skill guard and acknowledgment matching. |
| `GET /api/skills/content` | `desktop.skills.content` — implemented | Read an installed skill's SKILL.md by name and scoped profile. |
| `POST /api/skills/hub/install` | `desktop.skills.hub.install` — implementation pushed | Profile-owned queued install; calls scan-gated `do_install` without force, checks lockfile, records atomic private receipt. |
| `GET /api/actions/{name}/status` (native install IDs) | `desktop.skills.hub.action_status` — implementation pushed | Reads in-memory status or profile-private atomic receipt after worker restart. Unfinished receipts become explicit interrupted failures, never success. |
| `POST /api/actions/{name}/cancel` (native install IDs) | `desktop.skills.hub.cancel` — implementation pushed | Can cancel queued jobs only; running installers cannot be safely stopped mid-write. Exit 130 means canceled, not installed. |
| `GET /api/skills/hub/mutation/plan` | `desktop.skills.hub.mutation_plan` — implementation pushed | Read-only, owner-bound preflight validates Hub provenance, installed file hash, symlinks, and target path; returns short-lived one-time confirmation token. |
| `POST /api/skills/hub/mutation/commit` | `desktop.skills.hub.mutation_commit` — implementation pushed | Explicit `confirmed: true`; runs single-skill `update`/`uninstall` job with per-profile OS-exclusive lock and recoverable backups. Still requires Windows QA. |
| `POST /api/skills/hub/{uninstall,update}` (legacy one-step routes) | **Blocked in direct stdio** | Intentionally not mapped; the native UI uses two-step plan/confirm. Bulk updates remain disabled in direct mode. |
| `GET /api/skills/hub/{official,sources,search,preview,scan}` | `desktop.skills.hub.*` — implemented | Profile-scoped optional catalog, source discovery, search, SKILL.md preview and quarantine scanner; end-to-end testing pending. |
| `GET /api/tools/toolsets` | `tools.list` — provisional | Normalized toolsets list; complete configuration and readiness APIs are pending. |
| `POST /api/mcp/reload` | `reload.mcp` — provisional | Actual MCP lifecycle and approvals still require live acceptance. |
| `GET /api/cron/jobs` | `cron.manage(action=list)` — provisional | Cron scheduling/execution on direct-stdio has not passed end-to-end tests. |
| Interactive approvals | `respondToServerRequest` — provisional | Event fan-in exists; ownership, escalation and denial acceptance still required. |

### Native Skills Hub UI and installer safeguards (2026-11-21)

The hosted Hermes iframe in `apps/desktop/src/app/capabilities/skills/embedded-hub-picker.tsx`
has been replaced with a native React picker using profile-scoped REST/RPC for
catalog discovery, source search, SKILL.md preview and explicit security checks.
The existing resizable/collapsible panel behavior is retained.

The native install endpoint does **not** call the synchronous `skills.manage`
install RPC. It creates a profile-bound job through `tools/aro_desktop_skill_actions.py`,
captures the worker's Python context, and invokes the existing quarantine +
scan + policy-gated `aro_cli.skills_hub.do_install` without force. Exit 0 is
recorded only after the selected profile's Hub lockfile records the requested
full identifier. Jobs use opaque IDs, bounded logs/queue, profile-isolated
status queries and nonzero exit status on refusal or failure.

**Security and release limitations:** The UI scan is advisory and does not
pin remote source bytes; the installer independently fetches and scans again.
Jobs and bounded logs are periodically persisted as atomic, profile-private
receipts under the profile's skills/.hub/aro-actions directory. A new worker
reconciles unfinished receipts as interrupted failures (the result is uncertain),
not as success. Cancellations are only accepted while a job is queued via
Future.cancel(); a running installer cannot be interrupted safely. The React
Hub panel reports canceled exits separately and requires a fresh successful
preflight scan before another install.

**Native single-skill update/uninstall (draft implementation):** The two-step
`mutation_plan`/`mutation_commit` flow issues an expiring, profile-bound,
one-shot confirmation token. The worker rechecks installed content hashes,
source identity, target containment and symlink/junction refusal immediately
before writing, under an exclusive `profile-mutation.lock` file. A stale lock
is intentionally **not** stolen after a crash. Removal archives the original
folder into a profile-private `.hub/aro-backups` directory and drops its Hub
lock entry. Update retrieves the bundle from the *recorded* source only,
validates identity and file paths/size, scans it with `force=False`, retains
an original backup, verifies the new lockfile and disk hash, and attempts to
restore the old copy on a caught error. Previous versions are retained;
bulk update and legacy direct one-step destructive routes stay blocked.

**Remaining release risks:** A queued job receipt is not a filesystem
transaction. If the Windows worker dies during a rename/replacement, the
previous copy may require manual restoration from its backup. The exclusive
lock only covers OLYQA-native workers, not arbitrary external/legacy skill
writers or manual edits. Source bytes may change between UI preview and the
installer fetch; the actual installer scans the bytes it uses. Backup cleanup,
restore UI, cross-worker tests, profile authorization, and Windows crash/restart
acceptance are still required before this becomes the production default.
**Acceptance evidence recorded 2026-11-21:** Antigravity reported Windows
typecheck, Electron unit/build, Python tests, two Playwright flows, live
direct-stdio worker start, scoped skill install and uninstall, and receipt
reconciliation as PASS at earlier heads. These results are **reported evidence**;
they are not a run of the current source. CI/Nix/Docker jobs are blocked by
GitHub Actions account billing limits. The Playwright suite proved actual
install/uninstall but used a **synthetic** interrupted receipt, not a worker
force-killed during replacement. It did not perform an actual skill update or
send a provider-backed chat turn through the renderer.

**Additional unexecuted release-gate tests on this branch:**

- `tests/tools/test_aro_desktop_skill_mutations.py` now tests the actual
  staged/quarantine update installation rather than only a fake installer.
- `tests/tools/test_aro_skill_mutation_forced_kill.py` runs a Python child with
  a **disposable** local-source skill update, waits until the real installation
  path has removed the old directory, forcibly kills the child, and verifies
  that the previous version, recorded hash and stale fail-closed lock survive.
  It demonstrates manual recovery by restoring the backup *inside the sandbox*.
  This does **not** assert automatic recovery or a full Electron worker kill.
- `apps/desktop/e2e/aro-direct-stdio-chat.spec.ts` is an **opt-in** Windows
  test: `ARO_DIRECT_STDIO_CHAT_ACCEPTANCE=1`. It deliberately disables the
  Hermes compatibility server, starts the native worker, sends a real composer
  prompt to an isolated local fake model, observes streaming and requires
  the new assistant reply. The test **must pass before any gateway-free chat
  parity or default-runtime switch is claimed**.
- Screenshots from `aro-direct-stdio-acceptance.spec.ts` now write to
  `test.info().outputPath("screenshots")`, which Playwright retains after the
  disposable HOME is removed.

**Commands to execute (not yet run on latest head):**

```powershell
pytest -q tests/tools/test_aro_desktop_skill_mutations.py tests/tools/test_aro_skill_mutation_forced_kill.py
npm --prefix apps/desktop run typecheck
$env:ARO_DIRECT_STDIO_CHAT_ACCEPTANCE = '1'
npx --prefix apps/desktop playwright test e2e/aro-direct-stdio-chat.spec.ts e2e/aro-direct-stdio-acceptance.spec.ts
```

**No production cutover:** A real Electron mid-update process kill, safe
recovery UX, active-turn cancellation and UI-driven tools/approvals/browser
execution remain unverified; the migration stays draft.

### Native renderer chat transport (Issue #48, executed 2026-11-23)

**Root cause of the WebSocket dependency:** every renderer RPC
(`useGatewayRequest().requestGateway`, `requestGatewayForProfile`,
`requestGatewayForAgent`) went to `JsonRpcGatewayClient` over `/api/ws`, and
streamed events only entered the session store from that socket. With
`hermes serve` down, `prompt.submit` never reached a worker.

**Fix:** when the local transport is `direct-stdio` and the connection is
local (`isAroDirectStdioActive`, `apps/desktop/src/store/aro-transport.ts`),
those three request paths call `window.hermesDesktop.aroRuntime.request`
(Electron IPC → `AroRuntimeSupervisor` → `tui_gateway` stdio worker). Worker
`event` notifications (now carrying `session_id`/`seq`) are fed into the same
`emitLocalGatewayEvent` dispatcher the WebSocket uses, and server requests
(approvals/clarify) go through `dispatchPrimaryServerRequest`, so the existing
transcript, Stop, and approval UI are reused, not duplicated. Remote
connections never route natively. Gateway lease helpers are no-ops in native
mode. UI readiness reads `$directRuntimeReady` instead of the socket state.
Default transport is unchanged (`hermes-serve`).

**Executed on Windows at this branch's head:** desktop typecheck PASS; build
PASS; `aro-direct-stdio-chat.spec.ts` (composer Send → witnessed mock
`POST /v1/chat/completions` → running message while held → completed reply;
plus Stop mid-stream → turn ends → follow-up turn completes) PASS;
`aro-direct-stdio-acceptance.spec.ts` PASS; Python native runtime + skill
mutation + forced-kill tests 14 passed / 1 skipped. Second slice: manual approval
approve/deny and app-restart persistence (Recents + transcript + follow-up turn)
also pass natively; the REST bridge now serves session listings from
`session.list`, and native resume returns the transcript. Third/fourth slices: a forced
worker kill mid-turn now ends the turn with a recoverable error (the supervisor
closes still-open turns, since a dead worker cannot), restarts the worker and
never re-sends the prompt verbatim; separate profiles run in separate workers
and never list each other's sessions. Still unverified through the UI:
switching profiles via the profile picker.

**Required gate:** run Python JSON-RPC contract validation plus real Windows Electron
tests with `hermes serve` absent. Keep the `hermes-serve` default and compat
transport until every critical user journey passes.

### Full REST parity via in-process dashboard handlers (2026-11-26)

**Problem:** the renderer calls ~130 distinct `/api/*` routes; the bridge
hand-translated ~33 to stdio RPCs and refused the rest, so config/env writes,
model assignment, cron, files, providers etc. still needed `hermes serve`.
Hand-translating every route duplicates the dashboard DTOs and drifts from them.

**Decision:** the worker exposes one RPC, `desktop.rest`
(`tui_gateway/methods_rest.py`), that dispatches the request into the SAME
FastAPI app (`aro_cli.web_server.app`) over `httpx.ASGITransport` on one
long-lived loop — no socket, no port, same handlers, validation and session-token
auth (the precedent is `web_server._dashboard_selftest_once`). The bridge keeps
its verified dedicated RPCs and sends every other route there
(`viaDashboardRest`), mapping status/body exactly like `fetchJson` (>=400 →
`httpStatusError`, empty → null, HTML refused). Skills Hub mutations stay on the
tracked native plan/commit protocol. Only relative `/api/` paths without `#`,
`\` or `..` segments are accepted. Each profile's worker has that profile's
`HERMES_HOME`, so unscoped handlers resolve the right profile.

**Default flipped:** `ARO_RUNTIME_TRANSPORT` now defaults to `direct-stdio`;
`hermes-serve` / `serve` / `compat` opt back into the compatibility transport.

### Native boot without `hermes serve` (2026-11-26)

**Correction:** the embedded terminal never needed `hermes serve` locally — it
is `node-pty` in Electron, and `ensureTerminalBackend` only resolves SSH
remotes. Local media streams from disk in Electron as well.

**Boot:** for a local route under `direct-stdio`, `hermes:connection` returns a
native descriptor (`transport: 'aro-direct-stdio'`, empty `baseUrl`/`wsUrl`/
`token`) and `createWindow` no longer starts `hermes serve`. The renderer boot
(`use-gateway-boot.ts`) starts the profile's worker instead of dialing a socket
and fails honestly if it is not ready; the socket reconnect loop is a no-op for
that descriptor. When the primary worker comes back ready with a new pid (crash,
kill), the hook rebinds exactly as a socket reconnect does after its dial: stale
tile runtime bindings dropped, poll latch and busy flags reset, config and
sessions refreshed. Registry-scoped and remote routes are unchanged.

**On-demand HTTP backend:** the three consumers that dial the dashboard server
themselves — plugin sockets (`api/plugins.ts`), voice playback and sibling-profile
sockets — call `getConnection(profile, { httpBackend: true })`, which starts
`hermes serve` lazily. Native-local media scopes answer without spawning it.

**Background services:** whenever a native worker becomes ready, main calls
`desktop.services.start` (`tui_gateway/methods_desktop_services.py`) once per
worker process. Every worker runs the auto-archive/skill-maintenance loop, which
sweeps only its own profile (as each pooled per-profile backend's lifespan did);
the primary profile's worker also runs the dashboard's desktop cron ticker, which
ticks every local profile (`cron/.tick.lock` keeps it safe beside any other
ticker). Hosted group-chat rooms still start only
with `hermes serve`.

**E2E lanes:** `buildAppEnv` pins `ARO_RUNTIME_TRANSPORT=hermes-serve` for specs
written against a mock `hermes serve`; native specs opt into `direct-stdio` and
keep `HERMES_DESKTOP_BOOT_FAKE_ERROR` as a tripwire, so any `hermes serve` start
fails their boot.

---

## 5. What Fails if `hermes serve` is Unavailable (Gaps to Bridge)

If the background `hermes serve` process is stopped and `direct-stdio` is active:
1. **Direct `fetchJsonForBackend` in `main.ts`**:
   - `apps/desktop/electron/main.ts` has `handleHermesApiRequest` which attempts to HTTP `fetch()` against `http://127.0.0.1:<port>`.
   - **Resolution:** When in `direct-stdio` mode or when local server is unavailable, `main.ts` routes incoming `'hermes:api'` requests directly to `AroRuntimeSupervisor.request()`, translating REST path/method pairs to their corresponding stdio RPC methods.
2. **Direct WebSocket in `api/client.ts`**:
   - `HermesGateway` attempts `new WebSocket(getGatewayWsUrl)`.
   - **Resolution:** `apps/desktop/src/adapters/runtime.ts` provides `getActiveAroRuntimeAdapter()` and an opt-in native direct-stdio adapter. The renderer still defaults to `hermes-serve` until native API and streaming parity is verified.

---

## 6. Audit of Legacy Nous Services, Portal, and Billing Touchpoints

OLYQA must never require Nous accounts, subscriptions, or telemetry:

1. **Portal Auth / URLs**:
   - `apps/desktop/src/api/toolsets.ts`: `needs_nous_auth` flag for managed browser/computer-use.
   - `portal.nousresearch.com` URLs in `send-diagnostics-dialog.tsx`, `i18n`, and documentation.
   - **Rule:** Managed Nous tools must be hidden or marked unauthenticated without blocking local BYOK tools.
2. **Telemetry / Shared Metrics**:
   - `tui_gateway/methods_shared_metrics.py` and `apps/desktop/src/i18n/ar_common.ts`.
   - **Rule:** Telemetry defaults to OFF / NONE per ADR-0012. No usage stats, prompts, or logs are uploaded to Nous.
3. **Billing & Subscriptions**:
   - `apps/desktop/src/app/settings/billing/aro-billing-contract.ts` enforces `ARO_LIVE_PAYMENTS_ENABLED = false`.
   - Real billing is strictly BYOK (users pay model providers directly via their own API keys).
   - OLYQA Cloud Gateway (PR #46) enforces `byok_only: true` on Cloudflare free tier.

---

## 7. Skills Discovery Independence

Currently, `tools/skills_hub_search.py` contains:
```python
HERMES_INDEX_URL = "https://hermes-agent.nousresearch.com/docs/api/skills-index.json"
```

### Independence Strategy:
1. **Configurable Catalog URL**: Use `ARO_SKILLS_INDEX_URL` when configured. `HERMES_SKILLS_INDEX_URL` is an explicit legacy opt-in only; OLYQA's default does not contact Nous.
2. **Offline behavior**: Cache OLYQA's index separately from any legacy cache. No consolidated offline catalog is currently shipped; the documented `website/static/api/skills-index.json` is absent. Official bundled skills can still be discovered, but online community search depends on independent public registries until OLYQA ships its own index.
3. **Local Skills & Custom Skills**: Allow installing skills from local directories, git repositories, or zip archives without requiring the centralized index.
4. **Security Integrity**:
   - Enforce path traversal guards (`_is_path_redirect`, `_resolve_lock_install_path`).
   - Quarantine staging in `tools/skills_hub_install.py`.
   - Content hash verification and Skills Guard scanning.

---

## 8. Data Migration & Backward Compatibility Requirements

1. **Non-Destructive Copy Migration (`ADR-0006`)**:
   - Implemented in `apps/desktop/electron/aro-migration.ts`.
   - Copies `config.yaml`, `.env`, `active_profile`, `hermes.db`, `state.db`, `sessions/`, `skills/` from `~/.hermes` to `~/.aro`.
   - Governed by `.aro_migrated` marker; never deletes or alters the original `~/.hermes` files.
2. **Compatibility Transport**:
   - Keep `hermes-serve` transport available as an opt-in fallback via `ARO_RUNTIME_TRANSPORT=hermes-serve` or Settings UI toggle during the beta transition.
3. **Zero Interruption**:
   - Existing chat history, sessions, credentials, and custom skills remain 100% accessible under the new runtime.

---

## 9. Next Steps (Phased Implementation)

1. **Feature Branch:** Create `feat/aro-native-runtime-migration-20261121` targeting `AroMain`.
2. **Native Runtime Cutover:**
   - Wire `apps/desktop/src/adapters/runtime.ts` default to `direct-stdio`.
   - Bridge `'hermes:api'` calls in Electron `main.ts` to `AroRuntimeSupervisor` when running under direct stdio.
   - Implement missing event handlers for direct stdio streaming.
3. **Skills System:**
   - Update `tools/skills_hub_search.py` with `ARO_SKILLS_INDEX_URL` and offline bundled index fallback.
4. **Offline Acceptance:**
   - Verify Electron boots, chats, and streams with `hermes serve` completely stopped and no Nous credentials.
