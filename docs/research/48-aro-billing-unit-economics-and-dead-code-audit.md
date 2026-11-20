# Research 41: Aro Billing Separation, Dependency/Dead-Code Audit & Future Unit Economics

- **Date:** 2026-11-18
- **Base:** `refactor/aro-desktop-startup` (`ba403400f0`)
- **Related:** `docs/adr/0028-aro-independent-runtime-and-billing.md`, `docs/research/40-pr-c-progressive-disclosure-and-pr-d-provider-billing-audit.md`

---

## 1. Billing, Nous Portal & Gateway Dependency Audit

Every file listed in the mission brief was audited against live imports, RPC handlers, and tests:

| File / Surface | Current Responsibility | Coupling / Risk Found | Action in This Mission |
| --- | --- | --- | --- |
| `apps/desktop/src/app/settings/billing/index.tsx` | Default Settings -> Billing page | Queries Nous `billing.state` & `subscription.state` unconditionally on open; renders Nous balance/plan/card/upgrade UI as Aro's default billing screen; `AroCostDashboard` buried at the bottom. | **Replace default surface** with Aro Plan (Free Beta) + Usage & Costs + Provider Billing Links. Isolate Nous Portal billing into an explicit third-party provider section shown only when Nous is active/selected, with zero default calls or auto-redirects to Nous. |
| `apps/desktop/src/app/settings/billing/use-billing-state.ts` | Nous billing state derivation & fallback URLs | Exports `FALLBACK_PORTAL_URL = 'https://portal.nousresearch.com'`; logged-out state prompts Nous sign-in via `openFreeTierSignIn`. | Keep for isolated Nous provider panel compatibility; never invoke by default for non-Nous BYOK users. |
| `apps/desktop/src/app/settings/billing/aro-cost-dashboard.tsx` | Local BYOK token & spend forensics | Good foundation, but lacked active provider attribution, explicit estimation disclaimer, and provider billing links. | Upgrade into Aro's primary **Usage & Costs** panel with explicit non-authoritative estimate notice, active provider attribution, and local budget alerts. |
| `apps/desktop/src/app/capabilities/connectors/data/portal.ts` | Opens external connector admin page | Hard-fell back to `https://portal.nousresearch.com/connectors` even when no portal was configured. | Gate on an explicit configured portal URL (returns `false` instead of opening Nous Portal when unconfigured). |
| `apps/desktop/src/components/billing-banner.tsx` & `src/store/billing-block.ts` | In-chat out-of-credits wall | Treated `block.is_nous` as opening Aro's in-app Billing page, conflating Nous credit depletion with Aro product billing. | Clearly attribute the charging party (`Nous Portal`, `OpenAI`, `Anthropic`, etc.), open provider billing URL when available, and route non-URL recovery to Models & Providers / Usage & Costs without presenting Nous as Aro's account. |
| `apps/desktop/src/app/settings/index.tsx` | Settings sidebar navigation | Unconditionally mounted `useBillingState()` + `useSubscriptionState()` on EVERY Settings open (triggering 30s Nous polling even when viewing Appearance or Keybinds!). | Stop unconditional Nous billing polling from `SettingsView`; update nav to clean Aro sections (`Models & Providers`, `Usage & Costs`, `Aro Plan`) while keeping `?tab=billing` deep-link compatibility. |
| `apps/desktop/src/components/boot-failure-overlay.tsx` | Startup failure recovery UI | Line 456 had an external link to `https://portal.nousresearch.com` as a cloud sign-in fallback. | Keep only when user explicitly uses a Nous cloud connection; default local recovery points to offline workspace, retry, and runtime diagnostics. |
| `aro_cli/nous_billing.py` | HTTP client for Nous Portal `/api/billing/*` | Active backend for optional Nous provider users (`tui_gateway/billing_view.py`). | **Retain (isolated)** — used only when user explicitly uses Nous provider. Do not delete prematurely. |
| `aro_cli/nous_subscription.py` | Nous subscription managed-tool capability resolution | Active backend for optional Nous tool-gateway routing. | **Retain (isolated)** — only active when Nous auth/provider is configured. |
| `aro_cli/portal_cli.py` | `hermes portal` CLI helper | Optional CLI surface for Nous Portal users. | **Retain (isolated)** — zero impact on local Aro desktop startup. |
| `aro_cli/proxy/adapters/nous_portal.py` | Upstream proxy adapter for Nous inference API | Active provider adapter when `provider == "nous"`. | **Retain (isolated)** — required for users who explicitly choose Nous as an inference provider. |

### Safe Dead-Code & Duplicate-Surface Audit

- **Removed already in PR #43:** `apps/desktop/preview-demo.html` (verified unused).
- **Candidate surfaces reviewed and intentionally KEPT for now (evidence-based):**
  - `aro_cli/web_server.py` / `hermes serve`: Actively required by remote/SSH connections and desktop `/api/*` REST endpoints (`src/api/*.ts`) until every REST endpoint is migrated to direct IPC/stdio. Keep as `aro-hermes-serve` compatibility adapter.
  - `apps/desktop/src/app/settings/billing/{current-plan-card,plans-view,auto-reload-row,use-charge-poller,use-step-up,use-subscription-change}.tsx`: Still imported by the isolated Nous provider billing panel and covered by existing unit tests. Only remove if/when Nous provider billing management is moved strictly to external Nous Portal links.
  - `apps/desktop/src/aro/AroBridgeView.tsx` + `aro_bridge/`: Standalone stdlib JSONL bridge surface (`/aro-agent`) with dedicated tests (`bridge.test.ts`). Keep untouched.
- **No premature deletions performed.** All changes preserve backward compatibility and pass reference audits.

---

## 2. Future Aro Billing Architecture & Payment Processor Evaluation

Live payments are **explicitly disabled** in Aro Free Beta. Before enabling any real charges, Aro defines a payment-provider-independent contract (`apps/desktop/src/app/settings/billing/aro-billing-contract.ts`) covering:

- **Tiers:** `free_beta` (active launch tier, BYOK), `pro` (future individual/power-user subscription), `managed_ai` (future optional Aro-managed inference credits).
- **Server-authoritative entitlements:** Desktop caches signed/server-fetched entitlement snapshots (`entitlementVersion`, `expiresAt`, `features`) and never trusts mutable local flags for paid quotas.
- **Checkout & webhooks:** Hosted checkout sessions created server-side; verified webhook signatures (HMAC/Ed25519) with **idempotency keys** stored in an append-only billing ledger (`eventId` deduplication).
- **Lifecycle, refunds & tax:** Handle `created`, `updated`, `past_due`, `canceled_at_period_end`, `canceled`, `refunded`, and `chargeback` transitions cleanly with grace periods and automatic downgrade to Free without deleting local user data or sessions.
- **Metering, budgets & abuse prevention:** Per-account rate limits, velocity caps on managed credit spend, soft/hard budget caps, and **strict ledger separation** between:
  - `userProviderSpend` (BYOK — billed by OpenAI/Anthropic/Gemini/OpenRouter/Nous; Aro never marks up or invoices this)
  - `aroManagedSpend` (future Aro-managed credits — metered server-side against Aro's wallet)

### Merchant-of-Record Comparison: Paddle vs. Stripe

| Criterion | Paddle (Merchant of Record) | Stripe (Payment Processor + Stripe Tax) |
| --- | --- | --- |
| **Global Sales Tax / VAT / GST** | Paddle is the Merchant of Record: collects, files, and remits worldwide sales tax/VAT/GST across 100+ jurisdictions. | Aro is the Merchant of Record: must register, file, and remit in every nexus jurisdiction (Stripe Tax calculates, does not file). |
| **Fee Structure (illustrative standard)** | ~5% + $0.50 per transaction (all-in tax + chargeback tooling). | ~2.9% + $0.30 domestic (+ international/FX + ~0.5% Stripe Tax + ~0.7% Stripe Billing). |
| **Merchant Eligibility (India / global indie founder)** | Widely supports international SaaS payouts without requiring US LLC incorporation; strict SaaS product compliance review. | India domestic/export Stripe onboarding is invite-only / subject to strict RBI & entity requirements; US LLC (Stripe Atlas) common for global USD SaaS. |
| **Usage-Based / Managed Credits** | Supported via Paddle Billing one-time credit packs + subscriptions; prepaid credit ledger owned by Aro backend. | Best-in-class native meters, prepaid credit grants, and custom invoicing APIs. |
| **Recommendation** | **Recommended first processor for Aro Pro (flat subscription) & prepaid credit packs** due to MoR tax compliance and lower operational burden for an independent product. | **Recommended secondary / future option** if Aro scales enterprise invoicing or high-volume metered managed AI where lower base fees offset tax-filing overhead. |

---

## 3. Sustainable Pricing Proposal & Illustrative Unit Economics (Pre-Launch Proposal — Not Hardcoded in App)

> **Note:** These figures are an initial financial model for founder review prior to enabling live payments. None of these prices are hardcoded into the application UI.

### Proposed Tier Structure

1. **Aro Free Beta (Current Launch — $0/mo)**
   - Full local desktop app, local tools, MCP, browser, terminal, skills, offline workspace, local session storage.
   - BYOK inference (OpenAI, Anthropic, Gemini, OpenRouter, Ollama/local, optional Nous) — **$0 Aro inference COGS**.
   - Local token/cost forensics and budget alerts.
   - **Unit Economics:** ~$0 marginal cost per active user (distribution via GitHub Releases / CDN auto-updates < $0.02/user/mo).

2. **Aro Pro (Future Proposed Subscription — Target Range: $12–$19/mo, BYOK Included)**
   - Everything in Free, plus Aro-hosted value that has predictable, low marginal COGS:
     - Encrypted cross-device session/settings sync & backup
     - Remote mobile/desktop relay & scheduled cloud wake-ups
     - Priority updates, team-shareable skill/workflow bundles, and higher sync storage quotas
   - **Estimated Unit Economics (at $15/mo illustrative price):**
     - Payment/MoR fee (Paddle ~5% + $0.50): ~$1.25/mo
     - Sync/relay infra + object storage + auth per active user: ~$0.40–$0.90/mo
     - Support & overhead allocation: ~$0.85/mo
     - **Estimated Gross Margin:** **~80–85%** (~$12.00–$12.50 contribution/user/mo) because inference remains BYOK.

3. **Aro Managed AI Credits (Future Optional Add-On — Prepaid Packs + Auto-Top-Up)**
   - For users who prefer one-click frontier models without managing multiple API keys.
   - **Prepaid only** (eliminates unpaid usage fraud / chargeback burn).
   - **Proposed Pricing Structure:** Wholesale upstream token cost + **15%–20% platform margin** (explicitly disclosed; covers payment processing ~5–6%, fraud/refund reserve ~2%, routing/gateway infra ~2%, net margin ~6–10%).
   - **Abuse & Margin Guardrails:**
     - Strict prepaid balance check before every turn (fail-closed at $0).
     - Per-hour velocity caps and new-account spend ceilings during first 14 days.
     - Zero cross-subsidization: Free Beta never gives away unbudgeted free frontier inference funded by Aro.

### Key Architectural Principle
Keeping **Aro Pro** (software/sync/workflows) cleanly decoupled from **BYOK inference** and **Managed AI prepaid packs** ensures Aro can never suffer negative unit economics from heavy agent loops (which can burn $5–$50/day in tokens), while keeping the local BYOK desktop app genuinely free and independent.
