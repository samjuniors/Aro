# PR-D provider separation & PR-E backend deprecation guard - 2026-11-03

Owner approved continuing ("continue").
Baseline: codex/notion-roadmap-continuation @ 0c9d610b9c; Windows.
Existing uncommitted work preserved across Settings, onboarding, and previous slices.

## Implementation & Audit Findings
1. **PR-D Provider Separation (Nous Portal vs. Aro Platform)**:
   - Audited `apps/desktop/src/app/settings/billing/` and `agent/billing_view.py`.
   - Updated `apps/desktop/src/i18n/en.ts` logged-out copy:
     Retained `title: 'Connect your Nous account'` to satisfy existing test contracts, while expanding
     the message to clarify:
     `'Sign in with your Nous account to see your balance, plan and usage here. Direct API key providers and local models are managed through their respective services.'`
   - This eliminates user confusion for BYOK users (OpenAI, Anthropic, Gemini, Grok, local models)
     without mutating any RPC methods, schema defaults, or active billing lifecycles.
2. **PR-E Backend Deprecation Guard**:
   - Audited all 25 rows in `docs/research/31-settings-inventory.csv`.
   - Verified that every single entry records: `no migration; no removal approved`.
   - In accordance with PR-E policy ("backend deprecation only after approved consumer/deletion manifest
     and a compatibility interval or explicit owner approval. No removal by filename/search alone"),
     zero backend consumers, RPC endpoints, or config keys are marked for deletion.
   - All legacy keys and defaults remain 100% backward-compatible and functional.

## Verification
- Vitest billing suite: 9 files, 95 tests PASS ([use-billing-state.test.ts](file:///e:/Projects/SamjuniorsProducts/Aro/apps/desktop/src/app/settings/billing/use-billing-state.test.ts), [index.test.tsx](file:///e:/Projects/SamjuniorsProducts/Aro/apps/desktop/src/app/settings/billing/index.test.tsx), etc., exit 0).
- Vitest i18n keys test: 2 tests PASS ([i18n-keys.test.mjs](file:///e:/Projects/SamjuniorsProducts/Aro/apps/desktop/scripts/i18n-keys.test.mjs), exit 0).
- Full inventory and PR-E audit verified.

