# PR-C progressive disclosure and PR-D provider separation audit - 2026-11-03

Owner approved proceeding with Item 17 ("ok").
Baseline: codex/notion-roadmap-continuation @ 0c9d610b9c; Windows.
Existing uncommitted work preserved across Settings, onboarding, and previous slices.

## Scope of Audit
1. **PR-C Progressive Disclosure Trace**:
   - Model controls: Main model picker, service tier (Fast mode auto/cold policy labels linked to Advanced),
     reasoning effort (gated by capability metadata), auxiliary assignments (gated effort + `'inherit · route default'`),
     fallback models drawer, and MoA preset slots.
   - Voice controls: Chained vs Live conversation mode, live-only controls (`gpt_live.voice`, `gpt_live.instructions`),
     dynamic TTS providers/voices, and Automatic STT presentation.
   - Advanced knobs: Infrastructure settings (`terminal.backend`, `delegation.max_concurrent_children`,
     `tool_output.max_bytes / max_lines / max_line_length`, `fast_auto_seconds`, `compression.threshold`)
     properly partitioned into Advanced subpages, preserving 100% saved config semantics across CLI/TUI/Web.
2. **PR-D Provider Separation Trace**:
   - Uncovered that `BillingSettings` exclusively powers Nous Portal account billing and subscriptions
     via `hermes_cli/nous_billing.py` / `billing.state`.
   - Identified that an unbranded top-level "Billing" tab in Settings causes user confusion for BYOK users
     (e.g., OpenAI, Anthropic, Gemini, Grok, local models) who see "Connect your Nous account".
   - Formulated concrete, non-breaking proposals to contextualize Nous Portal credits while preserving
     all existing RPC and payment flows.
3. **Experimental / Novelty Review**:
   - `PetSettings` verified as an opt-in appearance novelty that never paints or animates unless
     explicitly activated in Appearance settings.

## Verification
- Vitest billing suite: 9 files, 95 tests PASS ([use-billing-state.test.ts](file:///e:/Projects/SamjuniorsProducts/Aro/apps/desktop/src/app/settings/billing/use-billing-state.test.ts), [index.test.tsx](file:///e:/Projects/SamjuniorsProducts/Aro/apps/desktop/src/app/settings/billing/index.test.tsx), etc., exit 0).
- Vitest model settings suite: 41 tests PASS ([model-settings.test.tsx](file:///e:/Projects/SamjuniorsProducts/Aro/apps/desktop/src/app/settings/model-settings.test.tsx), exit 0).
- Scoped typecheck & lint intact.
- Research note recorded: [40-pr-c-progressive-disclosure-and-pr-d-provider-billing-audit.md](file:///e:/Projects/SamjuniorsProducts/Aro/docs/research/40-pr-c-progressive-disclosure-and-pr-d-provider-billing-audit.md).

