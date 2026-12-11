# Aro Desktop Startup Refactor & Duplicate Frontend Audit (2026-11-18)

## 1. Root Cause & Virtual Environment Recovery

- **Root Cause:** `E:\Projects\SamjuniorsProducts\Aro\.venv\pyvenv.cfg` pointed to a relocated/previous Windows user profile:
  `home = C:\Users\Sumit\AppData\Roaming\uv\python\cpython-3.14-windows-x86_64-none`.
  Running `.venv\Scripts\python.exe` failed immediately with:
  `error: uv trampoline failed to spawn Python child process: Caused by: entity not found (os error 2)`.
- **Backup Preserved (zero user data deleted):**
  Moved broken `.venv` intact to gitignored backup path:
  `E:\Projects\SamjuniorsProducts\Aro\.cache\venv-backup-sumit-20261118`.
- **Rebuilt Under Current Account (`C:\Users\User_S`):**
  - Python base: `C:\Users\User_S\AppData\Local\hermes\tools\python-3.14.7+20260901-win32-x64\python.exe`
  - Package manager: `C:\Users\User_S\AppData\Local\hermes\tools\uv-0.12.3-win32-x64\uv.exe` (`uv 0.12.3`)
  - Commands: `uv venv --python <python> .venv` + `uv sync --locked --python <python> --extra web --group dev` (98 packages synced, exit 0).
- **Live Backend Health Verified:**
  Spawned `.venv\Scripts\python.exe -m hermes_cli.main serve --host 127.0.0.1 --port 0 --isolated` with `HERMES_DESKTOP=1` against a disposable temp `HERMES_HOME`:
  `HERMES_BACKEND_READY port=56568` → `GET /api/health` returned `200 {"ok":true,"auth_required":false,...}`.

## 2. Startup Preflight, Bounded Retry, Offline Workspace & Aro Runtime Adapter

- **Electron Startup Preflight & Bounded Retry (`apps/desktop/electron/startup-preflight.ts`, `source-backend.ts`, `main.ts`):**
  - `inspectVenvPyvenvCfg` parses adjacent `pyvenv.cfg` and verifies `home` + base Python binary exist before spawn.
  - `StartupPreflightError` fast-fails broken virtual environments immediately without wasting retries and produces actionable recovery copy (`brokenVenv` cause in `boot-failure-cause.ts`).
  - `runWithBoundedRetry` wraps local backend spawn/ready/health/WS probe (`maxAttempts: 2`, exponential backoff) while fast-failing terminal errors (`pyvenv.cfg`, `uv trampoline failed`, `EACCES`, `ENOSPC`, `EADDRINUSE`, superseded attempts).
- **Aro-Owned Runtime Adapter (`apps/desktop/electron/aro-runtime-adapter.ts` & `apps/desktop/src/adapters/runtime.ts`):**
  - Owns the desktop runtime boundary (`id: 'aro-hermes-serve'`, protocol `hermes-serve-jsonrpc-v1`) while preserving full `hermes serve` wire compatibility for tools, sessions, approvals, streaming, and SQLite persistence.
  - Exposes `$aroRuntimeStatus`, `isAvailable()`, `request()`, `enterOfflineMode()`, and `openRecovery()` in `apps/desktop/src/adapters/index.ts`.
- **Offline-Usable Aro Workspace (`apps/desktop/src/store/boot.ts`, `boot-failure-overlay.tsx`, `gateway-connecting-overlay.tsx`, `offline-runtime-banner.tsx`, `wiring.tsx`):**
  - Added `offlineMode` state and `enterOfflineWorkspaceMode()` / `exitOfflineWorkspaceMode()`.
  - Added **Continue offline** (`data-testid="boot-continue-offline"`) on `BootFailureOverlay` so users can immediately enter the Aro workspace when the agent backend is unavailable.
  - Added non-blocking `<OfflineRuntimeBanner />` (`data-testid="offline-runtime-banner"`) with **Retry backend** and **Recovery details** actions.
- **Optional Remote & Messaging Gateways (`apps/desktop/electron/backend-env.ts`, `aro_cli/web_server_lifecycle.py`, `aro_cli/web_server.py`):**
  - Local desktop launches default `ARO_OPTIONAL_GATEWAYS=1`, `ARO_OPTIONAL_REMOTE_GATEWAY=1`, `ARO_OPTIONAL_MESSAGING_GATEWAYS=1` (respecting explicit user opt-in overrides).
  - Backend skips eager `aro_cli.gateway` messaging import and guards optional `gateway.code_skew`, `tui_gateway.methods_groups`, and orphan messaging-gateway reaping when optional flags are active.

## 3. Duplicate Hermes Frontends Audit Matrix

License and attribution files (`LICENSE`, `NOTICE`) are preserved intact.

| Surface | Path | Workspace / CI / Runtime Evidence | Verdict |
| --- | --- | --- | --- |
| Aro Desktop | `apps/desktop/` | Primary Electron desktop app, `package.json` workspace, CI `js-tests.yml`, desktop release bundles | **Keep (Primary)** |
| Shared RPC Client | `apps/shared/` | `@hermes/shared` imported by `apps/desktop`, `web`, and `ui-tui` | **Keep (Active)** |
| Windows Setup Installer | `apps/bootstrap-installer/` | Tauri signed installer referenced by 5 CI workflows (`ci.yaml`, `bootstrap-installer.yml`, `bootstrap-installer-build.yml`, `install-e2e.yml`, `rust-tests.yml`) | **Keep (Active)** |
| Ink Terminal UI | `ui-tui/` | Active npm workspace, tested in `js-tests.yml`, `termux-verify.yml`, `tests.yml`, built by `scripts/build/tui.mjs` & installers | **Keep (Active)** |
| Web Dashboard SPA | `web/` | Active npm workspace, tested in `js-tests.yml`, built by `scripts/build/web.mjs` & `scripts/bundles/desktop.py` into `web_dist`, referenced by `aro_cli/main_web_build.py`, `scripts/generate_icons.py`, and `hermes dashboard` | **Keep (Active — removing breaks CI/bundling)** |
| Docs Site | `website/` | Docusaurus documentation site | **Keep (Active)** |
| Aro Workbench Prototype | `prototype/` | Aro's own Next.js 16 design workbench referenced by `scripts/generate_icons.py` and `scripts/aro_upstream_intake.py` | **Keep (Aro design reference)** |
| Standalone Preview Demo HTML | `apps/desktop/preview-demo.html` | Committed in upstream `#20059`; 0 build/runtime/script/test filesystem references (`preview-open.test.tsx:215` only contains a literal mock diff string) | **Removed (Proven unused)** |

## 4. Actions Runner Restriction, Real Agent-Execution & Clean-Installer Acceptance

### GitHub Actions Runner Restriction
- **Workflow-level restriction resolved (zero overlap with PR #42):**
  Replaced upstream Nous Research Enterprise larger-runner labels (`ubuntu-latest-32-core`, `windows-latest-32-core`, `windows-latest-32-arm-core`) with standard GitHub-hosted runners (`ubuntu-latest`, `windows-latest`) across all 7 PR CI sub-workflows called by `.github/workflows/ci.yaml`:
  `js-tests.yml`, `tests.yml`, `tests-os.yml`, `rust-tests.yml`, `e2e-desktop-core.yml`, `e2e-desktop-update.yml`, `e2e-desktop.yml`. All 7 validated via `js-yaml` (`YAML_OK 7`).
- **Account-level restriction (owner verification required):**
  Per `.agent/aro-program/MASTER-ROADMAP.md` (`CI run 41418024299`), GitHub previously blocked private-repo Actions execution due to account billing / Actions spending limit. Because `gh` CLI and `GITHUB_TOKEN`/`GH_TOKEN` are not configured in this local shell, verifying GitHub Billing → Spending limits and rerunning remote CI on the draft PR remains an owner action in GitHub.

### Real Agent-Execution E2E (Windows Electron + Rebuilt `.venv`)
- `e2e/boot.spec.ts`: **3/3 PASS** (preload bridge, live `hermes serve` + WS connect + composer ready)
- `e2e/boot-failure.spec.ts`: **2/2 PASS**
- `e2e/startup-recovery-offline.spec.ts`: **1/1 PASS** (dead backend → Continue offline → `OfflineRuntimeBanner` + interactive workspace → reopen recovery)
- `e2e/chat.spec.ts`: **3/3 PASS** (43.3s — live agent turn streaming, response rendering, stop/steer/queue)
- `e2e/core/interactive-prompts.spec.ts`: **1/1 PASS** (25.5s — live `clarify` tool round-trip + manual command approval run-once with real OS side effect + deny without wedged state + SQLite transcript oracle)
- `e2e/codex-session-recovery.spec.ts`: **1/1 PASS** (28.7s — dropped stream recovery + denied command settlement)
- `e2e/batch-clarify.spec.ts`: multi-question card test **PASS** (9.6s; second test in same shared session hit strict-mode 2-element check on prior settled card)
- Observed non-blocking harness gaps: `e2e/core/transcript-integrity.spec.ts` passed all multi-turn streaming/persistence steps and timed out only on the legacy Hermes `"Bots"` button label; `e2e/core/boot-lifecycle.spec.ts` is Linux-only (`fs.readdirSync('/proc')`).

### Clean Windows NSIS Installer Lifecycle
- Artifact built from `refactor/aro-desktop-startup`: `apps/desktop/release/Aro-0.0.0-x64-setup.exe` (`119.34 MB`, SHA-256 `8EAA408CE01268C54D447EA96C3EED237CA5E0E7A6BF1082ACF03CFD4D2F26AF`; `@electron/fuses` applied, `app.asar` readiness parser verified, 20 PEs scanned).
- Silent install (`/S /D=<isolated-temp>`): `INSTALL_EXIT=0`; verified `Aro.exe`, `resources/app.asar`, and `Uninstall Aro.exe`.
- Isolated live launch (`HERMES_HOME` + `HERMES_DESKTOP_USER_DATA_DIR` in temp sandbox): `LAUNCH_ALIVE=True`, `ARO_PROCS=4`, `MAIN_WS_MB=151.3`, `SANDBOX_LOGS=5`.
- Silent uninstall (`Uninstall Aro.exe /S`): `UNINSTALL_EXIT=0`, `INSTALL_DIR_EXISTS=False`, `REMAINING_FILES=0` (`CLEAN_INSTALLER_LIFECYCLE=PASS`).
