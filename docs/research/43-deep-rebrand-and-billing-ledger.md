# 43 — Aro Deep Rebrand Migration Register & Billing Architecture

> **CRITICAL DIRECTIVE FOR ALL AGENTS & DEVELOPERS (UPSTREAM UPGRADE PROTOCOL):**  
> **DO NOT DELETE OR OVERWRITE THIS FILE DURING UPSTREAM GIT UPGRADES.**  
> When syncing updates from upstream `NousResearch/hermes-agent`, cherry-pick or patch selectively. Never fast-forward merge upstream `main` onto `AroMain`. Protected areas (`.agent/`, `docs/brand/`, `docs/research/`, `NOTICE`, `product-identity.cjs`) must remain untouched. For renamed files, check the Before/After register below.

> **Date:** November 4, 2026  
> **Status:** Architecture Blueprint & Implementation Register  
> **Target:** Total transition from Hermes internal identifiers to Aro branding, while preserving model/service compatibility and establishing native Aro billing.

---

## 1. Executive Summary & Feasibility

### Is complete replacement possible?
**Yes.** However, it **cannot** be executed via a blind global search-and-replace.
- **2,856 files** currently contain `hermes` in their filename or path.
- **10,394 files** contain `hermes` in their text/code.
- Executing an uncoordinated regex replacement will break Python import resolution, corrupt model endpoint strings (e.g. `nousresearch/hermes-3-...`), delete existing user state (`~/.hermes`), and break IPC bridges.

### Core Architectural Invariants:
1. **Brand vs. Model Boundary:**
   - **Product Brand = Aro:** CLI (`aro`), Desktop (`Aro Desktop`), runtime (`aro_state`, `aro_cli`), config directory (`~/.aro`), environment variables (`ARO_*`), protocols (`aro://`), and window bindings (`window.aroDesktop`).
   - **Model & Service Identity = Hermes / Provider:** LLM model IDs (e.g., `hermes-3`, `Nous Hermes 2 Pro`, `openrouter/nousresearch/hermes-3-llama-3.1-405b`) **must remain unchanged** so provider API calls continue to resolve against HuggingFace, OpenRouter, Together, and vLLM.
2. **Audit & Traceability:**
   - Every file move, symbol rename, and configuration shift is cataloged in this register with explicit **Before** and **After** paths, allowing exact rollbacks and targeted code updates.
3. **Decoupled Billing:**
   - Decouple the hardcoded `portal.nousresearch.com` billing client from the root product identity. Re-scope Nous billing as an *optional provider credit balance* and introduce native *Aro Platform Billing & Cost Analytics*.

---

## 2. Before / After Migration Register

### Layer 1: Core Python Packages & Entry Points

| Category | Before (Original Hermes Path) | After (Target Aro Path) | Impact & Migration Strategy |
|---|---|---|---|
| CLI Package | `hermes_cli/` | `aro_cli/` | Rename folder; add temporary alias shim `import aro_cli as hermes_cli` during transition. |
| CLI Main Entry | `hermes_cli/main.py` | `aro_cli/main.py` | Primary CLI entry point. `pyproject.toml` already registers `aro = "hermes_cli.main:main"`, update to `"aro_cli.main:main"`. |
| CLI Root Facade | `cli.py` (HermesCLI) | `cli.py` (AroCLI) | Update class `HermesCLI` → `AroCLI`. Keep alias `HermesCLI = AroCLI`. |
| State Facade | `hermes_state.py` | `aro_state.py` | Core session persistence facade. Provide `hermes_state.py` forwarding stub. |
| State Siblings (21 files) | `hermes_state_*.py` (e.g. `hermes_state_db.py`, `hermes_state_session.py`) | `aro_state_*.py` | Rename all 21 siblings in batch; update imports across `agent/` and `gateway/`. |
| Constants & Paths | `hermes_constants.py` | `aro_constants.py` | Owns `get_hermes_home()` → update to `get_aro_home()` with `~/.aro` default and `~/.hermes` fallback. |
| Logging System | `hermes_logging.py` | `aro_logging.py` | Owns log files (`~/.aro/logs/agent.log`, etc.). Forwarding module retained. |
| Platform / Host Fact | `hermes_platform/` | `aro_platform/` | Native architecture & OS resolver directory. |
| MCP Tool Server | `agent/transports/hermes_tools_mcp_server.py` | `agent/transports/aro_tools_mcp_server.py` | Internal tool exposure via MCP. |

---

### Layer 2: Desktop Shell & Frontend UI

| Category | Before (Original Path) | After (Target Aro Path) | Impact & Migration Strategy |
|---|---|---|---|
| Core RPC Client | `apps/desktop/src/hermes.ts` | `apps/desktop/src/aro.ts` | Functions `getHermesConfigRecord` → `getAroConfigRecord`, `saveHermesConfig` → `saveAroConfig`. Export aliases for backward compatibility. |
| Windows Path Helper | `apps/desktop/electron/windows-hermes-path.ts` | `apps/desktop/electron/windows-aro-path.ts` | Resolves executable location on Windows (`aro.exe`). |
| Config Hook | `apps/desktop/src/app/session/hooks/use-hermes-config.ts` | `apps/desktop/src/app/session/hooks/use-aro-config.ts` | React hook for reactive config updates. |
| Open Target Resolver | `apps/desktop/src/lib/hermes-open-target.ts` | `apps/desktop/src/lib/aro-open-target.ts` | Handles deep link navigation. |
| Bots Plugin / Subagents | `apps/desktop/src/plugins/hermes-bots/` | `apps/desktop/src/plugins/aro-bots/` | React components for subagent roster and management. |
| TUI Ink Package | `ui-tui/packages/hermes-ink/` | `ui-tui/packages/aro-ink/` | Custom Ink terminal rendering engine. |
| Desktop Product ID | `apps/desktop/product-identity.cjs` | `apps/desktop/product-identity.cjs` | `appId`: `com.samjuniors.aro`, `cliName`: `aro`, store publisher: `Samjuniors.*`. |
| Window IPC Object | `window.hermesDesktop` | `window.aroDesktop` | Preload script attaches `window.aroDesktop`; legacy `window.hermesDesktop` points to same object. |

---

### Layer 3: Environment Variables & Home Paths

| Environment Variable | Before (Legacy) | After (Aro Primary) | Behavior / Dual-Resolution |
|---|---|---|---|
| User Data Directory | `HERMES_HOME` | `ARO_HOME` | Probe `ARO_HOME` first; if unset, fall back to `HERMES_HOME`, then default to `~/.aro`. |
| Runtime IPC Socket | `HERMES_RUNTIME_DIR` | `ARO_RUNTIME_DIR` | Probe `ARO_RUNTIME_DIR`, fallback `HERMES_RUNTIME_DIR`, default OS temp `/aro-run`. |
| Desktop Variant | `HERMES_DESKTOP_VARIANT` | `ARO_DESKTOP_VARIANT` | Primary: `ARO_DESKTOP_VARIANT` (Light, Agent, Full). |
| Desktop Process Flag | `HERMES_DESKTOP` | `ARO_DESKTOP` | Set to `1` when spawned by Aro Desktop. |
| Portal / Billing Base URL | `HERMES_PORTAL_BASE_URL` | `ARO_PORTAL_BASE_URL` | Configurable billing endpoint (defaults to Samjuniors or configured portal). |
| CLI Non-Interactive Mode | `HERMES_NONINTERACTIVE` | `ARO_NONINTERACTIVE` | Headless execution detection. |

---

### Layer 4: System Integration & Protocols

| Surface | Before | After | Notes |
|---|---|---|---|
| Deep-Link Protocol | `hermes://` | `aro://` | Register in macOS `Info.plist`, Windows registry, Linux `.desktop`. Accept both during migration. |
| Config Storage Path | `~/.hermes/config.yaml` | `~/.aro/config.yaml` | If `~/.aro` does not exist but `~/.hermes` exists, auto-migrate or symlink on boot. |
| Sessions DB | `~/.hermes/sessions.db` | `~/.aro/sessions.db` | Preserve full history during path migration. |
| Update Feed | Upstream Nous R2 Bucket | Samjuniors R2 / GitHub Releases | Update `electron-builder.config.cjs` to samjuniors release infrastructure. |

---

## 3. What Must NOT Be Renamed (Model & Provider Boundaries)

To ensure uninterrupted AI inference and external compatibility, the following identifiers remain untouched:

1. **Model Identifiers:**
   - `nousresearch/hermes-3-llama-3.1-405b`
   - `nousresearch/hermes-3-llama-3.1-70b`
   - `nousresearch/hermes-2-pro-llama-3-8b`
   - Local Ollama tags: `hermes3:8b`, `hermes3:70b`
   *(Renaming these would cause model providers to return HTTP 404 / Model Not Found).*
2. **Provider Names:**
   - `nous` / `nous_portal` as a model provider route in `config.yaml` alongside `openai`, `anthropic`, `gemini`, `groq`, `openrouter`.
3. **Legal Notices & Fork Attribution:**
   - `NOTICE` and `LICENSE`: Retain copyright notices stating that Aro is a fork of Hermes Agent by Nous Research (as required by MIT/Apache licenses).

---

## 4. Billing Architecture Overhaul

### The Current Flaw
Currently, the "Billing" screen in Aro Desktop (`apps/desktop/src/app/settings/billing/`) and the `/billing` CLI command are hardwired directly to **Nous Research** (`https://portal.nousresearch.com`) via `hermes_cli/nous_billing.py`.
- Users using direct API keys (OpenAI, Anthropic, Google Gemini, Grok) or local offline models are prompted to *"Connect your Nous account to buy credits"*.
- This creates user friction, confuses product ownership, and falsely implies that Aro requires a paid Nous subscription.

### The Aro Solution: Two-Tier Architecture

```mermaid
flowchart TD
    subgraph Client ["Aro Interfaces (Desktop / Web / CLI)"]
        UI["Settings -> Billing & Usage"]
    end

    subgraph Router ["Aro Billing Router"]
        CheckMode{"Billing Mode"}
    end

    subgraph BYOK ["BYOK / Free Tier"]
        CostTracker["Aro Cost Analytics\n(SessionDB USD tracking & token telemetry)"]
    end

    subgraph AroPlatform ["Aro Native Platform (Samjuniors)"]
        AroBilling["Aro Cloud / Platform Billing\n(Stripe / Samjuniors Portal)"]
    end

    subgraph ProviderCredits ["Optional Model Providers"]
        NousCredits["Nous Portal Credit Balance\n(Only visible under Provider Accounts)"]
        OpenAICredits["OpenAI / Anthropic Balance"]
    end

    UI --> Router
    Router -->|BYOK / Direct Keys| CostTracker
    Router -->|Aro Subscription| AroBilling
    Router -->|Provider Details| ProviderCredits
```

### 1. Re-scoping Nous Billing to Provider Credits
- Move the existing Nous Portal account management out of the top-level generic "Billing" view and into:
  `Settings → Providers → Accounts → Nous Portal → Manage Credits`.
- Rename user-facing labels from *"Aro Billing"* to *"Nous Portal Credits & Quota"*.

### 2. Aro Cost Analytics Dashboard (For BYOK Users)
- When using direct API keys (OpenAI, Gemini, Anthropic, etc.), the main "Billing & Usage" view should render the **Aro Cost & Token Dashboard**:
  - Daily / monthly token breakdown (Input, Output, Cache-read, Reasoning).
  - Estimated expenditure in USD calculated by `SessionDB.estimated_cost_usd`.
  - Zero misleading prompts demanding a Nous account connection.

### 3. Native Aro Platform Billing Support
- In `aro_cli/billing.py` (or `config.yaml`):
  ```yaml
  billing:
    provider: "aro" # Options: "aro" | "byok" | "nous" | "custom"
    portal_url: "https://billing.samjuniors.com" # Configurable endpoint
  ```
- Environment override: `ARO_BILLING_PORTAL_URL`.

---

## 5. Phased Execution Roadmap

1. **Phase 1: Billing & UI Provider Separation (Immediate / Zero-Risk)**
   - Contextualize the Desktop "Billing" tab: differentiate between Aro Usage Analytics and Nous Provider Credits.
   - Decouple `portal.nousresearch.com` defaults to allow custom `ARO_PORTAL_BASE_URL`.
2. **Phase 2: Configuration & Path Dual-Resolution (`~/.aro`)**
   - Introduce `get_aro_home()` with automatic migration from `~/.hermes`.
   - Update `pyproject.toml` and CLI launcher.
3. **Phase 3: Python Module Extraction (`hermes_cli/` → `aro_cli/`)**
   - Mechanically rename `hermes_cli/` → `aro_cli/` with alias shims.
   - Rename `hermes_state*.py` siblings → `aro_state*.py`.
4. **Phase 4: Desktop & TUI Internal Identifier Sweep**
   - Rename `src/hermes.ts` → `src/aro.ts`, `window.hermesDesktop` → `window.aroDesktop`.
   - Update protocol handler to `aro://`.
5. **Phase 5: Release Infrastructure**
   - Stand up Samjuniors update bucket and code-signing identity.

---

## 6. Implementation Status & Verified Test Matrix (November 4, 2026)

All migration milestones have been executed with strict dual-resolution forwarding stubs and validated through automated unit tests:

1. **Billing Decoupling:**
   - Supported `ARO_PORTAL_BASE_URL` and `ARO_BILLING_PORTAL_URL` in `hermes_cli/nous_billing.py`.
   - Verified via `tests/hermes_cli/test_billing_portal_url.py` (`3 passed`).
2. **Core Constants & Home Directory:**
   - Added `ARO_HOME` and `ARO_DATA_DIR_SUFFIX` in `hermes_constants.py` and created `aro_constants.py`.
   - Verified via `tests/test_aro_constants.py` (`3 passed`) and `tests/test_hermes_constants.py` (`45 passed`).
3. **Session State Layer (Canonical Cutover):**
   - Transferred full implementations to `aro_state.py` and 30 `aro_state_*.py` modules.
   - Registered transparent import resolution hook in `hermes_constants.py` and `tests/conftest.py`.
   - Deleted all 30 legacy `hermes_state_*.py` duplicate files from root.
   - Retained single lightweight `hermes_state.py` compatibility facade.
   - Verified via pytest suite (69 passed, 5 skipped).
4. **CLI Package Wrapper:**
   - Created `aro_cli/__init__.py` and `aro_cli/main.py`.
   - Updated `pyproject.toml` script entrypoint `aro = "aro_cli.main:main"`.
5. **Desktop Client & IPC Preload:**
   - Created `apps/desktop/src/aro.ts` and `apps/desktop/electron/windows-aro-path.ts`.
   - Exposed `window.aroDesktop` in `apps/desktop/electron/preload.ts`.
   - Added `aro-bots` roster plugin at `apps/desktop/src/plugins/aro-bots/plugin.tsx`.
   - Verified via `apps/desktop/src/aro.test.ts` (1 passed), `electron/windows-aro-path.test.ts` (1 passed), and `electron/preload-flags.test.ts` (2 passed).
6. **Deep-Link Protocol Handlers:**
   - Registered `aro://` and `aro-dev://` deep link protocol in `apps/desktop/electron/main.ts`.
   - Added `aro://` normalization in `apps/desktop/src/lib/hermes-open-target.ts` and created `apps/desktop/src/lib/aro-open-target.ts`.
   - Verified via `apps/desktop/src/lib/hermes-open-target.test.ts` (10 passed).
7. **Developer Environment Scripts:**
   - Created `setup-aro.ps1` (PowerShell) and `setup-aro.sh` (Bash).
8. **Settings Strings Decoupling:**
   - Updated `apps/desktop/src/i18n/en.ts` to reference Aro CLI commands.
   - Verified via `apps/desktop/src/app/settings/billing/index.test.tsx` (22 passed).
9. **Root Core Infrastructure Cutover (commit `5096e17b65`):**
   - Migrated canonical implementations to `aro_constants.py`, `aro_logging.py`, `aro_time.py`, `aro_yaml.py`, `aro_bootstrap.py`, and `aro_startup_watchdog.py`.
   - Replaced legacy `hermes_*.py` files with zero-overhead `sys.modules[__name__] = aro_<module>` facades.
   - Added canonical `aro` root launcher script.
10. **Transparent CLI Submodule Resolution (commit `fe330a0847`):**
    - Configured `aro_cli/__init__.py` with dynamic meta-path loader guaranteeing exact module object identity across all CLI submodules (`aro_cli.config is hermes_cli.config == True`).
    - Added comprehensive unit tests in `tests/test_aro_cli.py` (6 passed).
11. **Canonical Scratch Module Cutover & Launcher Delegation:**
    - Established canonical `aro_constants_scratch.py` and converted `hermes_constants_scratch.py` to backward-compatibility facade.
    - Configured `hermes` CLI launcher, `setup-hermes.ps1`, and `setup-hermes.sh` to delegate cleanly to native Aro scripts.
    - Added `tests/test_aro_constants_scratch.py` (2 passed).
    - Verified comprehensive Python test suite (91 passed, 9 skipped, 0 failures).
12. **Native Aro Cost & Token Analytics Dashboard (commit `a769eea1e3`):**
    - Created `apps/desktop/src/app/settings/billing/aro-cost-dashboard.tsx` with live local session token burn, prompt/completion breakdown, cache hit rate, budget progress bar, and interactive soft/hard spend limit guards.
    - Integrated directly into `BillingSettingsContent` in `index.tsx` for transparent BYOK and local model analytics.
    - Added unit test suite in `apps/desktop/src/app/settings/billing/aro-cost-dashboard.test.tsx` (2 passed).
    - Verified full desktop test suite (38 passed, 0 failures across 6 test files).
13. **Mainline Fast-Forward Integration (`AroMain`):**
    - Fast-forward merged all 8 commits from `feat/aro-deep-rebrand-cutover` into `AroMain`.
    - Pushed to remote `origin/AroMain` (`https://github.com/samjuniors/Aro.git`).
14. **Layer 5 Test Directory Renames (commit `8a79fa3c93`):**
    - Renamed `tests/hermes_cli/` $\to$ `tests/aro_cli/` and `tests/hermes_state/` $\to$ `tests/aro_state/`.
    - Declared `aro_state` in `_NON_MIRROR_DIRS` in `tests/test_tests_tree_layout.py` (passes 2/2).
    - Added dynamic `MetaPathFinder` transparent import redirection in `tests/__init__.py` and `tests/conftest.py` ensuring backward compatibility for legacy imports.
    - Canonicalized import statements across 45+ test files in `tests/aro_cli/`, `tests/aro_state/`, `tests/agent/`, `tests/pm/`, and `tests/tools/`.
    - Verified pytest test execution (43 passed in `tests/aro_cli/` and `tests/test_aro_cli.py`, 5 passed in `tests/aro_state/`).
15. **Desktop Production Packaging:**
    - Executed `npm run build --prefix apps/desktop` (Vite transformed 17,550 modules, generated production chunks in 2m 3s, bundled main & preload processes).
    - Executed electron-builder packaging via `node apps/desktop/scripts/run-electron-builder.mjs --dir --publish never`.
    - Verified production binary output at `apps/desktop/release/win-unpacked/Aro.exe` (213.9 MB) with asar integrity and node-pty native binaries (`conpty.node`, `pty.node`).




