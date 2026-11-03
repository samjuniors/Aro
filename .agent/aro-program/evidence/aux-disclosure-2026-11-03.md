# Auxiliary reasoning disclosure - 2026-11-03

Owner approved research38 with continue. Windows baseline0c9d610b9c;
codex/notion-roadmap-continuation. Existing dirty work preserved.

## Implementation
New narrow AuxiliaryReasoningField renders a metadata note and explicit Edit reasoning
override action only when draft catalog reasoning=false. True/unknown retain ordinary
editing. It uses existing Select/Button/i18n primitives; no vendor names or new resolver.
The parent keys disclosure by task/provider/model, keeping effort in auxDraft. Changing
identity resets disclosure without resetting High/Off/inherit. Explicit reveal focuses
the Select; neither visibility nor reveal writes. Two strings use English fallback.
No backend/default/API/dependency/prompt/toolset changes. Prior readback fix preserved.

## Red and green
Extended existing parameterized invariant for High/Off/inherit, unknown metadata and
provider aliases. Before production edit:3failed1passed37skipped,exit1,8.75s.
Log .cache/aux-disclosure-red.log. Missing disclosure/gating demonstrated on baseline.

From apps/desktop: node ../../node_modules/vitest/vitest.mjs run --project ui
src/app/settings/model-settings.test.tsx src/app/settings/stale-aux-dismissal.test.ts
src/components/ui/__tests__/no-raw-visuals.test.ts --maxWorkers=2
PASS47 tests/3files,exit0,17.93s. .cache/aux-disclosure-ui-green.log.
Tests verify alias lookup, saved values, unknown compatibility, reveal/no assignment,
capable->nonreasoning identity reset and unchanged value on Apply. A jsdom focus assertion
after a previous model menu conflicted with Radix's deferred focus restoration; keyboard
focus is verified in the actual Electron journey instead of freezing test timing.

Translation manifest generated; Vitest scripts/i18n-keys.test.mjs:2PASS,exit0.
Complete npm run typecheck PASS,exit0; scoped zero-warning ESLint PASS,exit0.
Logs .cache/aux-disclosure-i18n.log and aux-disclosure-typecheck.log.

Mandatory scripts/run_tests.sh tests/hermes_cli/test_aux_assignment_reasoning_effort.py
tests/hermes_cli/test_inventory_reasoning_caps.py tests/agent/test_auxiliary_reasoning_catalog_floor.py
tests/agent/test_auxiliary_reasoning_field_rejection_retry.py -j 2 --file-retries 0
-p no:cacheprovider, HERMES_PYTHON=.cache/stt-test-env/Scripts/python.exe:
PASS17 tests/4files,exit0,8.0s,no skips. .cache/aux-disclosure-backend.log.

Real Electron extended existing model-speed-policy journey, retries0/workers1:
HERMES_DESKTOP_PYTHON=.cache/stt-test-env/Scripts/python.exe;
node ../../node_modules/@playwright/test/cli.js test e2e/model-speed-policy.spec.ts
--workers=1 --retries=0 --reporter=list --output=../../.cache/aux-disclosure-e2e-fixed
PASS1 journey,exit0,12.5s. .cache/aux-disclosure-e2e-fixed.log.
Actual config/catalog/assignment routes and model_overrides for named custom:mock;
no browser-response stub, real provider credentials or inference. Verified known-false
initial hide; keyboard reveal/focus; unchanged YAML False before Apply; model change
preserving Off as none; switch back hides again; reveal and Cancel leave config unchanged.
Previous speed/window/navigation assertions also pass. Screenshot inspected: note,
focused Off field and existing Codex layout unclipped.
Initial fixture put its override under generic custom, whose catalog omitted mock-model;
diagnostic showed the actual custom:mock row. Corrected fixture identity, no production
resolver workaround. Initial/diagnostic logs retained separately.

Final node apps/desktop/scripts/build.mjs PASS,exit0, with current-source freshness
receipt. .cache/aux-disclosure-build-final.log. git diff --check PASS,exit0.
Attack review: stale false can be explicitly overridden; unknown stays editable;
identity change cannot leak disclosure or erase saved effort. Full UI/full lint,
narrow/screen-reader/remote/live-provider acceptance remain open. No release claim.
G0 HOLD. No commit/push/merge. Next: audit inheritance wording versus runtime precedence.
