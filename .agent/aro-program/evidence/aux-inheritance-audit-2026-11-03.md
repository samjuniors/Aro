# Auxiliary reasoning effort inheritance audit and copy update - 2026-11-03

Owner approved Option 1 ("ok do it").
Baseline: codex/notion-roadmap-continuation @ 0c9d610b9c; Windows.
Existing uncommitted work preserved across Settings, onboarding, and previous slices.

## Implementation
1. Audited runtime reasoning precedence in `agent/auxiliary_client.py` and `hermes_constants.py`:
   - An unset auxiliary task effort (`reasoning_effort: null` or omitted in YAML) does NOT inherit
     the main conversation model's reasoning effort (`agent.reasoning_effort` or `agent.reasoning_overrides[main_model]`).
   - Rather, it falls through to the destination route / model default (or explicit per-call arguments).
   - Documented in `docs/research/39-auxiliary-reasoning-inheritance-audit.md`.
2. Applied Option 1 copy update in `apps/desktop/src/i18n/en.ts`:
   - Updated `inheritMainEffort: 'inherit · route default'` (replacing `'inherit · main model effort'`).
   - Preserved substring `'inherit'` so existing test contracts continue to pass cleanly.
   - Accurately conveys runtime behavior to the user without adding speculative core infrastructure.

## Verification
- Vitest Model Settings tests (`apps/desktop`):
  `node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/model-settings.test.tsx --maxWorkers=2`
  **PASS**: 41 tests passed (exit code 0).
- Vitest i18n keys test:
  `node ../../node_modules/vitest/vitest.mjs run scripts/i18n-keys.test.mjs`
  **PASS**: 2 tests passed (exit code 0).
- Backend auxiliary reasoning effort contracts:
  `scripts/run_tests.sh tests/hermes_cli/test_aux_assignment_reasoning_effort.py`
  **PASS**: 3 tests passed (exit code 0).
- Scoped git diff and whitespace checks:
  `git diff --check` PASS, exit 0.

