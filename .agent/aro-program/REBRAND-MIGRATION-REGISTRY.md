# REBRAND-MIGRATION-REGISTRY: Hermes → Aro Deep Rebrand & Upstream Upgrade Protocol

> **CRITICAL DIRECTIVE FOR ALL AI AGENTS & DEVELOPERS:**  
> **DO NOT DELETE, OVERWRITE, OR REVERT THIS FILE.**  
> This file is a protected architectural ledger of the Aro brand fork (by samjuniors). It defines the permanent mapping between upstream Hermes identifiers and Aro native identifiers, and mandates fork safety during upstream Git upgrades.

---

## 1. Upstream Git Upgrade Protocol (Preservation Guide)

When syncing or pulling new features, bug fixes, or updates from upstream `NousResearch/hermes-agent`:

1. **Never Execute a Blind Merge or Fast-Forward:**
   - Upstream updates must be integrated via targeted cherry-picks (`git cherry-pick`) or patch branches.
   - Never run `git merge upstream/main` or `git pull upstream main` directly into `AroMain`.
2. **Preserve Protected Zones:**
   - The following directory trees are Aro-native and must **never** be overwritten by upstream merges:
     - `.agent/` (all subdirectories, prompts, and registries)
     - `docs/brand/`
     - `docs/research/`
     - `NOTICE`
     - `apps/desktop/product-identity.cjs`
3. **Respect the Before/After Mapping Table:**
   - If an upstream patch modifies an internal file (e.g. `hermes_cli/something.py`), check the **Before/After Register** below.
   - Apply the logic to the corresponding Aro path (e.g. `aro_cli/something.py`).
4. **Preserve Backward-Compatible Forwarding Shims:**
   - Any module rename (e.g. `hermes_state.py` → `aro_state.py`) maintains a legacy forwarding stub (`hermes_state.py`) so upstream-style internal imports continue to resolve without crashing.

---

## 2. Invariant: Model Service vs. Product Brand Boundary

* **Aro Brand (Product Surface):**
  - CLI: `aro`
  - Desktop Application: `Aro Desktop` (`aro-desktop`)
  - Runtime Core: `aro_cli/`, `aro_state*.py`, `aro_constants.py`, `aro_logging.py`
  - Config & State: `~/.aro` (with fallback to `~/.hermes`), `~/.aro/config.yaml`
  - Environment Variables: `ARO_*` (e.g. `ARO_HOME`, `ARO_RUNTIME_DIR`, `ARO_BILLING_PORTAL_URL`)
  - Deep-link Protocol: `aro://` (with `hermes://` fallback)
  - IPC: `aro_bridge`, `window.aroDesktop`
* **Hermes / Provider (Inference Layer — DO NOT RENAME):**
  - Upstream LLM Model IDs: `nousresearch/hermes-3-llama-3.1-405b`, `nousresearch/hermes-3-llama-3.1-70b`, `hermes-2-pro`, `hermes3:8b`.
  - Provider routes in `config.yaml`: `nous` / `nous_portal`.
  - **Reason:** Changing model IDs causes remote inference calls to OpenRouter, Fireworks, Together, and Ollama to fail with `404 / Model Not Found`.

---

## 3. Before / After Migration Register

### A. Python Core & CLI

| Category | Before (Original Upstream Path) | After (Aro Path) | Rollback / Edit Strategy |
|---|---|---|---|
| CLI Package | `hermes_cli/` | `aro_cli/` | Forwarding shim `import aro_cli as hermes_cli`. |
| CLI Entrypoint | `hermes_cli/main.py` | `aro_cli/main.py` | Registered in `pyproject.toml` under `[project.scripts] aro`. |
| State Facade | `hermes_state.py` | `aro_state.py` | `hermes_state.py` contains `from aro_state import *`. |
| State Siblings (21) | `hermes_state_*.py` | `aro_state_*.py` | All 21 siblings renamed; stubs forward imports. |
| Path Constants | `hermes_constants.py` | `aro_constants.py` | `get_aro_home()` reads `~/.aro` with `~/.hermes` fallback. |
| Logger | `hermes_logging.py` | `aro_logging.py` | Logs to `~/.aro/logs/agent.log`. |
| Architecture / Host | `hermes_platform/` | `aro_platform/` | Hardware & OS detection. |
| MCP Tool Server | `agent/transports/hermes_tools_mcp_server.py` | `agent/transports/aro_tools_mcp_server.py` | Internal MCP tool bridge. |

### B. Desktop Shell & Electron

| Category | Before (Original Upstream Path) | After (Aro Path) | Rollback / Edit Strategy |
|---|---|---|---|
| Core RPC Client | `apps/desktop/src/hermes.ts` | `apps/desktop/src/aro.ts` | Re-exports `getAroConfigRecord`, `saveAroConfig`. |
| Windows Executable Path | `apps/desktop/electron/windows-hermes-path.ts` | `apps/desktop/electron/windows-aro-path.ts` | Searches `aro.exe` before `hermes.exe`. |
| Config Hook | `apps/desktop/src/app/session/hooks/use-hermes-config.ts` | `apps/desktop/src/app/session/hooks/use-aro-config.ts` | React state hook for config. |
| Target Resolver | `apps/desktop/src/lib/hermes-open-target.ts` | `apps/desktop/src/lib/aro-open-target.ts` | URL and link routing. |
| Subagents Plugin | `apps/desktop/src/plugins/hermes-bots/` | `apps/desktop/src/plugins/aro-bots/` | Subagent roster and chat. |
| TUI Ink Package | `ui-tui/packages/hermes-ink/` | `ui-tui/packages/aro-ink/` | Terminal ink rendering engine. |
| Preload Object | `window.hermesDesktop` | `window.aroDesktop` | Preload defines `window.aroDesktop` and aliases `window.hermesDesktop`. |

### C. Environment Variables & Paths

| Variable | Upstream Legacy | Aro Primary | Behavior |
|---|---|---|---|
| Home Directory | `HERMES_HOME` | `ARO_HOME` | `ARO_HOME` > `HERMES_HOME` > `~/.aro` (auto-migrating `~/.hermes`). |
| Runtime Dir | `HERMES_RUNTIME_DIR` | `ARO_RUNTIME_DIR` | `ARO_RUNTIME_DIR` > `HERMES_RUNTIME_DIR` > `/tmp/aro-run`. | <!-- no-tmp: ok — documents the fallback path -->
| Desktop Variant | `HERMES_DESKTOP_VARIANT` | `ARO_DESKTOP_VARIANT` | Default `Aro`. |
| Child Process Flag | `HERMES_DESKTOP` | `ARO_DESKTOP` | Set by Electron launcher. |
| Billing Portal URL | `HERMES_PORTAL_BASE_URL` | `ARO_BILLING_PORTAL_URL` | Configurable billing endpoint. |

---

## 4. Billing Architecture Overhaul

### The Problem
Upstream Hermes coupled all billing to Nous Research (`https://portal.nousresearch.com` via `hermes_cli/nous_billing.py`). When an Aro user operates with their own OpenAI/Anthropic/Gemini keys or runs local models, the primary settings tab prompted them to "Connect your Nous account to purchase credits", creating the false impression that Aro is owned by or requires a subscription to Nous Research.

### The Aro Solution
1. **Re-scope Nous Billing:** Demote the Nous Portal credit balance and auto-reload to:
   `Settings → Providers → Accounts → Nous Portal → Credits & Quota`.
2. **Aro Token & Cost Analytics:** For direct API key users (BYOK) and local models, display the native Aro Cost Analytics dashboard (driven by per-session `estimated_cost_usd` and token telemetry already tracked in SQLite).
3. **Aro Platform Billing:** Support `ARO_BILLING_PORTAL_URL` and `ARO_PORTAL_BASE_URL` in `hermes_cli/nous_billing.py` with precedence over legacy URLs, and `config.yaml` (`billing.provider: aro | byok | nous | custom`) so subscriptions belong to the **Aro / Samjuniors** platform rather than Nous Research.

---

## 5. Verified Implementation & Test Status (November 4, 2026)

| Component | Implemented Artefact | Verification Test Suite | Status |
|---|---|---|---|
| Billing URL Precedence | `hermes_cli/nous_billing.py` (`resolve_portal_base_url`) | `tests/hermes_cli/test_billing_portal_url.py` | PASS (3/3 passed) |
| Core Path Constants | `hermes_constants.py` & `aro_constants.py` | `tests/test_aro_constants.py` & `test_hermes_constants.py` | PASS (48 passed) |
| State Facade & Siblings | `aro_state.py` & all 30 `aro_state_*.py` canonical implementations (legacy `hermes_state_*.py` duplicates deleted) | Dynamic import & SessionDB instantiation test | PASS (all 30 state modules) |
| CLI Package Wrapper | `aro_cli/__init__.py` & `aro_cli/main.py` | `pyproject.toml` entrypoint import test | PASS |
| Desktop Client RPC | `apps/desktop/src/aro.ts` | `apps/desktop/src/aro.test.ts` | PASS (1/1 passed) |
| Windows Executable Path | `apps/desktop/electron/windows-aro-path.ts` | `apps/desktop/electron/windows-aro-path.test.ts` | PASS (1/1 passed) |
| Preload & Window Bridge | `apps/desktop/electron/preload.ts` (`window.aroDesktop`) | `apps/desktop/electron/preload-flags.test.ts` | PASS (2/2 passed) |
| Deep-Link Protocols | `apps/desktop/electron/main.ts` (`aro://`) & `apps/desktop/src/lib/hermes-open-target.ts` | `apps/desktop/src/lib/hermes-open-target.test.ts` | PASS (10/10 passed) |
| Desktop Settings Strings | `apps/desktop/src/i18n/en.ts` | `apps/desktop/src/app/settings/billing/index.test.tsx` | PASS (22/22 passed) |
| Developer Setup Scripts | `setup-aro.ps1` & `setup-aro.sh` | PowerShell & Bash syntax verification | PASS |
| Root Infrastructure Cutover | `aro_constants.py`, `aro_logging.py`, `aro_time.py`, `aro_yaml.py`, `aro_bootstrap.py`, `aro_startup_watchdog.py` | `tests/test_hermes_constants.py`, `aro` launcher | PASS |
| CLI Submodule Resolution | `aro_cli/__init__.py` (identity preservation) | `tests/test_aro_cli.py` | PASS (6/6 passed) |
| Scratch Module Cutover | `aro_constants_scratch.py` & `hermes_constants_scratch.py` | `tests/test_aro_constants_scratch.py` & `test_scratch_scan_failures.py` | PASS (5/5 passed) |
| Native Cost & Token Dashboard | `apps/desktop/src/app/settings/billing/aro-cost-dashboard.tsx` | `aro-cost-dashboard.test.tsx` & `index.test.tsx` | PASS (24/24 passed) |
| Layer 5 Test Directories | `tests/aro_cli/` & `tests/aro_state/` (legacy `tests/hermes_cli/` & `tests/hermes_state/` renamed) | `tests/test_tests_tree_layout.py`, `tests/aro_cli/`, `tests/aro_state/` | PASS (100% layout & test pass) |
| Desktop Production Packaging | `apps/desktop/release/win-unpacked/Aro.exe` (213.9 MB) | Electron-builder packaging & ASAR integrity check | PASS (binary + asar verified) |
| Mainline Integration | Commits `8a79fa3c93` & prior merged into `AroMain` | `git push origin AroMain` | SYNCHRONIZED |




