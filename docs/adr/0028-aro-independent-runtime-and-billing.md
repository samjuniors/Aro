# ADR-0028: Aro Independent Agent Runtime & Billing Architecture

- **Status:** Accepted (Phased Rollout)
- **Date:** 2026-11-18
- **Base Branch:** `refactor/aro-desktop-startup` (`ba403400f0`, PR #43)
- **Implementation Branch:** `feat/aro-independent-runtime-billing`

## Context

Aro is an independent Windows Electron AI agent desktop application built on top of the reusable agent engine (`run_agent.py`, `agent/`, `tools/`, `tui_gateway/`). Historically, the desktop app inherited two hard external dependencies from Hermes:

1. **Startup and local execution coupling to Hermes Gateway (`hermes serve`)**:
   - Electron main spawned a full FastAPI/Uvicorn HTTP + WebSocket server (`aro_cli/web_server.py`) even for strictly single-user local desktop usage.
   - Any failure in Python environment bootstrapping, port binding, or optional gateway initialization blocked workspace launch.
   - PR #43 (`refactor/aro-desktop-startup`) added startup preflight, bounded retry, `ARO_OPTIONAL_GATEWAYS=1`, and offline workspace mode (`apps/desktop/electron/aro-runtime-adapter.ts`, `apps/desktop/src/adapters/runtime.ts`), but local agent execution still required `hermes serve` over loopback HTTP/WS.

2. **Billing and account coupling to Nous Portal**:
   - The default Settings -> Billing surface (`apps/desktop/src/app/settings/billing/`) queried `billing.state` / `subscription.state` against `https://portal.nousresearch.com`, presented Nous credits/subscriptions as the application's default billing account, and prompted BYOK users to sign into Nous Portal.
   - Connector admin links (`apps/desktop/src/app/capabilities/connectors/data/portal.ts`), boot-failure links, and billing walls (`apps/desktop/src/components/billing-banner.tsx`) defaulted to Nous Portal URLs and treated Nous as the product's account authority.

## Decision

### 1. Aro-Owned Agent Runtime Architecture

Introduce a modular **Aro Agent Runtime** owned by Electron main (`AroRuntimeSupervisor`) with pluggable transports behind one Aro-owned contract:

```
Electron Renderer (Aro UI)
  │  src/adapters/runtime.ts (AroRuntimeAdapter)
  ▼  contextBridge IPC (window.hermesDesktop.aroRuntime)
Electron Main Process
  │  electron/aro-runtime-supervisor.ts (AroRuntimeSupervisor)
  ├── Primary Local Adapter:  aro-direct-stdio  (stdin/stdout JSON-RPC 2.0 -> python -u -m tui_gateway.entry)
  ├── Compatibility Adapter:  aro-hermes-serve  (existing hermes serve loopback WS/HTTP; retained until full parity)
  └── Optional Remote Adapter: remote/SSH/cloud (independently enabled, never required for local startup)
```

#### Investigation of ACP (`acp_adapter`) vs Direct Stdio JSON-RPC (`tui_gateway.entry`)

We audited both existing stdio protocols in the repository:

| Capability | `acp_adapter` (`python -m acp_adapter.entry`) | `tui_gateway.entry` (`python -u -m tui_gateway.entry`) |
| --- | --- | --- |
| Transport | JSON-RPC over stdio (Agent Client Protocol) | JSON-RPC 2.0 over stdio (`StdioTransport`) |
| Agent execution & streaming | Yes | Yes |
| Tool execution, MCP, Browser, Computer-Use | Partial (ACP tool calls only) | **Full parity** (all `tools/`, MCP discovery, browser, computer-use, skills) |
| Interactive approvals & permissions | ACP permission requests | **Full parity** (`approval`, `clarify`, desktop tool requests) |
| Sessions, persistence, search, resume | ACP session load/list only | **Full parity** (SQLite `SessionDB`, profiles, projects, lineage, search) |
| Subagents & local background jobs | Not exposed | **Full parity** (`methods_subagents`, background process streams, cron) |
| Desktop config / models / vault / display RPCs | Not in ACP schema | **Full parity** (40+ `tui_gateway/methods_*.py` handlers) |
| Zero HTTP/WebSocket/Hermes Gateway required | Yes | **Yes** |

**Decision:** Use **`tui_gateway.entry`** as the backing engine for Aro's direct stdio worker adapter (`aro-direct-stdio`), supervised by `AroRuntimeSupervisor` in Electron main. Retain `acp_adapter` solely for external IDE clients (VS Code / Zed / JetBrains) and retain `aro-hermes-serve` as the compatibility adapter until every desktop REST surface has a direct IPC/stdio equivalent and passes full acceptance.

#### Runtime Responsibilities & Supervision
- **Process supervision:** Electron main owns worker spawn, `gateway.ready` handshake, JSON-RPC request/response multiplexing, streaming `event` forwarding, server-to-client approval/clarify forwarding, bounded stderr ring buffer, crash detection, and sliding-window bounded auto-restart.
- **Offline-first workspace:** Aro launches and renders its workspace immediately regardless of whether Python, a model provider, or network access is available. Unavailable workers surface nonblocking warnings and explicit restart/repair actions rather than infinite spinners.
- **Optional gateways:** Remote gateways and messaging bridges (Telegram, Discord, Slack, etc.) are disabled by default (`ARO_OPTIONAL_GATEWAYS=1`) and independently enabled only when the user opts in.

### 2. Aro-Owned Billing, Free Beta (BYOK), and Future Billing Readiness

1. **Aro Free Beta (Launch Model):**
   - No Aro subscription required.
   - Users connect their own API keys (OpenAI, Anthropic, Google Gemini, OpenRouter, or compatible local endpoints such as Ollama/LM Studio) stored via OS-backed credential storage where available.
   - Model inference is billed directly by the user's chosen provider.
   - Local usage tracking (`AroCostDashboard`) displays tracked tokens, cache hit rate, provider attribution, and estimated cost with explicit disclaimers that estimates are non-authoritative.
   - Zero fabricated Aro plans, balances, or credits.

2. **Strict Separation of Third-Party Provider Billing (Nous Isolation):**
   - Remove Nous Portal from Aro's default Billing/Plan landing view, default upgrade buttons, default payment-method links, and default connector admin fallbacks.
   - Never interpret Nous credits or external provider credits as Aro credits.
   - Retain existing Nous provider RPCs (`billing.state`, `subscription.state`, `billing.charge`, etc.) and backend modules (`aro_cli/nous_billing.py`, `aro_cli/nous_subscription.py`, `aro_cli/proxy/adapters/nous_portal.py`) **strictly isolated** behind an explicit **"Third-Party Provider Billing: Nous Portal"** section that only surfaces when the user explicitly selects Nous as their inference provider or opens Nous provider billing, transparently identifying **Nous Research** as the charging party.

3. **Payment-Provider-Independent Future Billing Contract (`aro-billing-contract.ts`):**
   - Define `AroPlanTier` (`free_beta` | `pro` | `managed_ai`), `AroEntitlement`, `AroSpendAttribution` (strictly separating `user_provider` BYOK spend from future `aro_managed` spend), `AroBillingWebhookEvent`, and `AroBillingProviderAdapter` (supporting future Paddle or Stripe integration).
   - Hard-guard live payment actions as disabled in Free Beta: no hardcoded prices, no live checkout, no live payment credentials, no active subscriptions.

### 3. Settings Information Architecture

Keep existing deep-link routes (`?tab=billing`, `?tab=providers`, `?tab=config:model`) backward-compatible while clarifying user-facing ownership:
- **Models & Providers:** Connection status, BYOK credentials, model selection, local endpoints, and direct external provider billing links.
- **Usage & Costs:** Locally tracked tokens, estimated session spend with explicit limitations, provider attribution, and local soft/hard budget alerts.
- **Aro Plan:** Free Beta status, BYOK clarity, and future subscription readiness without fake checkout. (Optional third-party Nous provider billing appears only as a clearly labeled external provider panel when relevant.)

## Migration & Rollback Strategy

1. **Stage 1 (Docs & Contracts):** Land ADR-0028, dead-code/billing audit (`docs/research/48-aro-billing-unit-economics-and-dead-code-audit.md`), and pricing/unit-economics proposal.
2. **Stage 2 (Direct Runtime Supervisor):** Ship `AroRuntimeSupervisor` (`aro-direct-stdio`) alongside `aro-hermes-serve` behind transport selection (`ARO_RUNTIME_TRANSPORT=direct-stdio|hermes-serve`). Default local compatibility remains `hermes-serve` for legacy HTTP `/api/*` callers while `aro-direct-stdio` handles direct JSON-RPC/stdio agent execution, diagnostics, crash recovery, and transport switching.
3. **Stage 3 (Aro Billing & BYOK UI):** Replace default Billing UI with Aro Plan (Free Beta) + Usage & Costs + Provider Billing Links, isolate Nous provider billing, fix `billing-banner.tsx` and `portal.ts`, remove Nous featured-provider promotion, and preserve existing RPC compatibility.
4. **Stage 4 (Verification & Gradual Cutover):** Record verification evidence and independent review (`docs/research/49-aro-independent-runtime-verification-and-review.md`). Once every remaining `/api/*` endpoint used by desktop is migrated to direct IPC/stdio and passes all 10 Windows acceptance scenarios, switch default local transport to `direct-stdio` and keep `hermes-serve` strictly for optional remote/web modes.
5. **Rollback:** At any point prior to cutover, setting `ARO_RUNTIME_TRANSPORT=hermes-serve` reverts local execution to the verified `hermes serve` path with zero schema or user-data migration needed.

## Consequences

- **Positive:** Aro boots offline without Hermes Gateway or Nous; direct stdio eliminates port conflicts, loopback firewall prompts, and HTTP/WS overhead for local agent runs; users never confuse Nous Portal with Aro billing; future Paddle/Stripe billing can plug in cleanly without rewriting UI or usage accounting.
- **Trade-offs:** Maintaining both `aro-direct-stdio` and `aro-hermes-serve` adapters during migration adds a dedicated supervisor + IPC layer (`aro-runtime-supervisor.ts`, `aro-runtime-ipc.ts`, `aro-runtime-types.ts`), mitigated by sharing one `AroRuntimeAdapter` contract and unified JSON-RPC 2.0 wire frames.
