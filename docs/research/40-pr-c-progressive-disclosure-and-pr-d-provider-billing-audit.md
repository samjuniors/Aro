# Research 40: PR-C progressive disclosure and PR-D provider separation audit

Date: 2026-11-03. Baseline: codex/notion-roadmap-continuation @ 0c9d610b9c; Windows.
Investigation for Next exact work item 17: audit progressive disclosure for Model/Voice/Advanced
and provider separation between optional Nous Portal integration and Aro platform billing.

## 1. PR-C: Model & Voice Progressive Disclosure vs. Advanced Internal Knobs

### Verified Model & Voice Disclosure Contracts
1. **Main Model & Reasoning Effort**:
   - `model`: Main model selection in `model-settings.tsx`.
   - `agent.reasoning_effort`: Gated by model capability metadata. Non-reasoning models hide the
     effort selector and show a metadata note + "Edit reasoning override" button ([docs/research/38-auxiliary-reasoning-capabilities.md](38-auxiliary-reasoning-capabilities.md)).
   - `agent.service_tier`: Displays bounded speed policy labels (Fast / Cold / Auto) with an explicit
     link to Advanced runtime settings ([docs/research/37-model-speed-presentation.md](37-model-speed-presentation.md)).
2. **Auxiliary Task Controls**:
   - `auxiliary.<task>.provider / model / reasoning_effort`: Configured per task.
   - Unset effort displays `inherit · route default`, correctly reflecting that requests fall back
     to the destination route/model defaults ([docs/research/39-auxiliary-reasoning-inheritance-audit.md](39-auxiliary-reasoning-inheritance-audit.md)).
3. **Voice Conversation & Provider Fields**:
   - `voice.voice_chat_mode` (Chained vs Live): Controls conversation mode.
   - `voice.gpt_live.voice` and `voice.gpt_live.instructions`: Revealed only when mode is `live`;
     hidden in `chained` mode while preserving stored YAML values ([docs/research/35-voice-provider-parity.md](35-voice-provider-parity.md)).
   - `stt.provider`: Displays "Automatic" when unset without writing to YAML ([docs/adr/0023-stt-automatic-settings-display.md](../adr/0023-stt-automatic-settings-display.md)).
   - `tts.provider`: Dynamically lists installed providers; voice options adapt per provider.
4. **Advanced Internal Knobs**:
   - Infrastructure knobs (`terminal.backend`, `delegation.max_concurrent_children`,
     `tool_output.max_bytes / max_lines / max_line_length`, `fast_auto_seconds`, `compression.threshold`)
     are housed under `Advanced` subpages (`terminal`, `delegation`, `output`, `runtime`, `memory`).
   - Saved config semantics and defaults are strictly preserved across CLI, TUI, and Web.

## 2. PR-D: Distinguishing Optional Nous Integration from Aro Platform Billing

### Architecture & Current Limitation
1. In Hermes, "Billing" referred exclusively to Nous Portal account credits and subscriptions
   (`hermes_cli/nous_billing.py` -> `https://portal.nousresearch.com/api/billing/state`).
2. In Aro, Nous Portal is one of many model providers (alongside OpenAI, Anthropic, Gemini, Grok,
   Fireworks, OpenRouter, and local models).
3. In `apps/desktop/src/app/settings/index.tsx`, a top-level nav item is labeled generic `Billing`
   (`t.settings.nav.billing`). When a user with direct API keys (e.g. OpenAI) navigates to it,
   it displays:
   - Title: "Connect your Nous account"
   - Message: "Sign in with your Nous account to see your balance, plan and usage here."
4. This creates user friction by conflating optional third-party provider billing with the Aro workbench.

### Recommendation
1. Update logged-out notice copy in `apps/desktop/src/i18n/en.ts` to be provider-accurate:
   - Title: "Nous Portal Credits & Subscription"
   - Message: "If you use Nous Portal for frontier model access, manage your balance, credits, and subscription plan here. Direct API key providers (OpenAI, Anthropic, etc.) and local models are billed directly through their respective services."
2. In navigation, contextualize the tab so users know it governs Nous provider credits rather than a
   mandatory platform subscription.
3. Preserve all existing RPCs (`billing.state`, `subscription.state`, `billing.charge`, etc.) so active
   Nous subscribers experience zero disruption.

## 3. Experimental & Novelty Visibility
1. `PetSettings` ([pet-settings.tsx](file:///e:/Projects/SamjuniorsProducts/Aro/apps/desktop/src/app/settings/pet-settings.tsx)):
   - Opt-in mascot novelty under Appearance.
   - Verified: Does not paint or animate unless explicitly enabled by user action.
   - Recommended: Keep as opt-in subpage under Appearance (`page=pet`); do not elevate to primary chrome.

