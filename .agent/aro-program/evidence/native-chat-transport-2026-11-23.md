# Native chat transport (Issue #48) — handoff 2026-11-23

- Branch: `feat/aro-native-chat-transport-issue-48`, based on PR #47 head `a0af7906a8`.
- Draft PR targets `feat/aro-native-runtime-migration-20261121` (PR #47). Nothing merged.
- Architecture + root cause: ADR-0031 §"Native renderer chat transport".

## What works (executed on Windows, Hermes gateway forced unavailable)
- Visible composer Send → `aroRuntime.request('prompt.submit')` → Electron IPC →
  `AroRuntimeSupervisor` → `tui_gateway` stdio worker → local mock provider
  (`POST /v1/chat/completions` witnessed) → streamed events → transcript.
- Stop mid-stream ends the turn; a follow-up turn in the same window completes.
- Skills Hub direct-stdio acceptance still passes.
- Manual approval: the native approval card gates a real `terminal` call; Deny never runs it and the
  denial reaches the model; Approve releases it to execution.
- Restart: close Electron, relaunch on the same disposable profile, the session is listed in Recents,
  its transcript reloads, and a follow-up turn completes in the same session.

## Second slice (restart/approval) fixes
- `electron/aro-stdio-rest-bridge.ts`: `/api/sessions`, `/api/profiles/sessions` and
  `/api/profiles/sessions/sidebar` are served from the worker's `session.list` in the REST
  `SessionInfo` shape (previously the sidebar route threw `AroStdioUnsupportedRouteError`, so
  Recents was empty after restart). Archived-only listings are empty natively (no RPC flag yet).
- `use-session-actions/index.ts`: in native mode `session.resume` is sent without
  `omit_messages`/`defer_history`, because there is no REST transcript server to fill it in.

## Key files
- `apps/desktop/src/store/aro-transport.ts` — `$preferredLocalTransport`, `isAroDirectStdioActive` (kept side-effect free; importing `adapters/runtime` from `store/gateway.ts` broke 40+ vitest files).
- `apps/desktop/src/store/gateway.ts`, `src/app/gateway/hooks/use-gateway-request.ts` — native request routing.
- `apps/desktop/src/adapters/runtime.ts` — event/server-request bridge, readiness → `$gatewayState`.
- `apps/desktop/electron/aro-runtime-supervisor.ts` — forwards `session_id`/`seq` on events.
- `apps/desktop/e2e/aro-direct-stdio-chat.spec.ts` — streaming + Stop gates.

## Verification commands (PowerShell, from repo root)
```powershell
npm --prefix apps/desktop run typecheck
npm --prefix apps/desktop run build
$env:ARO_DIRECT_STDIO_CHAT_ACCEPTANCE = '1'
cd apps/desktop; npx playwright test e2e/aro-direct-stdio-chat.spec.ts e2e/aro-direct-stdio-acceptance.spec.ts
bash scripts/run_tests.sh tests/tui_gateway/test_aro_direct_stdio_runtime.py tests/tools/test_aro_desktop_skill_mutations.py tests/tools/test_aro_skill_mutation_forced_kill.py
```

## Results at this head
| Check | Result |
|---|---|
| Desktop typecheck (4 configs) | PASS |
| Desktop build | PASS |
| Native chat gate (stream, Stop/continue, approve/deny, restart persistence) | PASS (4/4) |
| Direct-stdio + Skills Hub acceptance | PASS |
| Python native runtime / skills / forced-kill | 14 passed, 1 skipped (Windows symlink privilege) |
| Desktop vitest | 33 files fail; 32 fail identically on clean `a0af7906a8`; the 33rd (`electron/update-prerequisites.test.ts`) passes alone — load flake |
| Compat `e2e/chat.spec.ts` (hermes serve) | FAIL — also fails on clean baseline: backend "stopped right after it started" |

## Open defects / next action
1. Pre-existing: compat-mode `hermes serve` backend exits at boot in the e2e sandbox (blocks proving compat mode). Investigate backend logs first.
2. Host limit: this Windows host has no Git-for-Windows bash, so the terminal tool reports
   "No shell found" after approval; the approved side effect is asserted only when a shell exists.
3. The offline banner ("Aro agent runtime unavailable") still shows while the native runtime is
   ready, and `/api/sessions/{id}/messages` maps to `session.history`, which needs a live session.
4. Not yet proven on native transport: profile switch isolation, real worker kill mid-turn,
   switching between two existing sessions.

## Third slice (worker kill)
- Supervisor tracks turns opened by `message.start` and, when the worker dies, closes each still-open one with a `message.complete` status `error` (recoverable) carrying the real exit reason. Before this the UI showed the killed turn running forever.
- e2e: forced taskkill of the worker mid-stream -> error card with user Retry, worker restarts with new pid, original prompt sent exactly once, follow-up turn completes. PASS.
- Hermes crash auto-continue (desktop.auto_continue) is intentional and untouched.

## Fourth slice (profile isolation, 2026-11-25)
- e2e: a UI turn on `default` and a real turn on a disposable `profiles/work` (second worker over IPC) run in separate worker processes; neither profile's `session.list` nor sidebar lists the other's session. PASS. Profile switching through the profile picker UI is NOT covered.
- Full native suite at branch head: 7/7 PASS (stream, Stop, approve/deny, restart, worker kill, profile isolation, Skills Hub).
- Local env note: this checkout's `node_modules` workspace links pointed at a nonexistent `F:` copy (install run elsewhere on 2026-11-24); they were re-pointed to this checkout. `npm ci` now refuses npm 11.13 (root `engines` requires `<11.10 || >=11.17`).

## Fifth slice (offline banner, 2026-11-25)
- `OfflineRuntimeBanner` hid only on boot state, so after a failed hermes-serve boot it kept saying "Aro agent runtime unavailable" while the native worker served chat. It now also hides while direct-stdio is the chosen transport and the worker is ready, and reappears if that worker goes down. Unit test + native e2e assert it; startup-recovery-offline and free-beta-independence specs (banner must still show when nothing serves) pass.

## Sixth slice (full REST parity + default flip, 2026-11-26)
- New worker RPC `desktop.rest` (`tui_gateway/methods_rest.py`) runs the dashboard FastAPI app in-process over `httpx.ASGITransport` (no port, same handlers/auth). The bridge (`electron/aro-stdio-rest-bridge.ts`) keeps its dedicated RPCs and sends every other `/api/*` route there; Skills Hub mutations stay on native plan/commit. Design: ADR-0031 §"Full REST parity".
- `ARO_RUNTIME_TRANSPORT` now defaults to `direct-stdio` (`hermes-serve`/`serve`/`compat` opt out). `hermes serve` still boots eagerly and still serves the terminal PTY, media protocol and lifespan services (cron ticker, auto-archive).
- Evidence: `tests/tui_gateway/test_desktop_rest.py` (real handler parity, 404 surfaced, path guard); bridge vitest 35/35; acceptance e2e step 4b (with hermes serve down: config schema read, `PUT /api/env` lands in the sandbox `.env`, unknown route → 404) PASS.
- Removed two broken `// TEMP-DIAG` lines from the in-progress profile-switch slice (`src/store/profile.ts` had an unterminated string; the e2e spec logged console lines).
- Local env: test interpreter built with `pm.build_env` outside the repo (the checkout `.venv` points at a deleted uv Python); `node_modules` workspace junctions re-pointed from a missing `E:` copy to this checkout again.
- In-progress profile-switch slice regression (found by bisect): its native branch in `ensureGatewayProfile` returned before publishing `$gateway`, so approvals reported "Aro is offline" and the post-kill follow-up never completed. Fix: for the primary profile the native branch still publishes the client via `ensureGatewayForProfile` (local `applyActive`, no socket dial; `primaryGatewayProfile()` added to `store/gateway.ts`).
- Results at this head: native e2e 8/8 PASS (stream, Stop, approve/deny, restart, worker kill, profile isolation, sidebar profile switch, acceptance incl. 4b); vitest store/adapters/aro-electron/approval 202 files / 2238 tests PASS; renderer + electron tsc clean. `tsconfig.e2e.json` fails on `e2e/design/gateway.spec.ts:111` (implicit any) — already committed at HEAD, untouched.
