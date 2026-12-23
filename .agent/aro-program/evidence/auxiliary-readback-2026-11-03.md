# Auxiliary reasoning readback fix - 2026-11-03

Owner approved ADR0024 with continue. Windows; baseline0c9d610b9c;
codex/notion-roadmap-continuation; earlier dirty work preserved.

## Change and intent
models.py::_auxiliary_effort_for_display projects recognized values through the
canonical parse_reasoning_effort parser. False and disable spellings become none;
valid levels become canonical; absent/empty remains null; unknown text stays visible.
GET does not write. POST omitted/null/value behavior and runtime reasoning are unchanged.
No migration, new endpoint/schema, dependency, secret or prompt/toolset change.

## Red / green contracts
Added one backend invariant exercising real authenticated GET/POST, actual temporary
profile YAML, multiplex Alpha->Beta->Alpha, config-byte preservation on GET and sibling
isolation. Covers False, disabled/false/none aliases, whitespace/case levels, missing/empty,
unknown text, dictionary disable and invalid0 (kept inspectable). Read/apply preserves
disable; omitted effort preserves it; deliberate null clears only the selected task.
One UI invariant verifies canonical Off persists when changing the auxiliary model.

Before production edit, mandatory runner on test_aux_assignment_reasoning_effort.py:
1failed2passed,exit1; assertion shows False->null and noncanonical alias readback.
Log .cache/aux-readback-red.log.

Mandatory scripts/run_tests.sh tests/hermes_cli/test_aux_assignment_reasoning_effort.py
tests/agent/test_auxiliary_reasoning_floor.py tests/agent/test_auxiliary_reasoning_catalog_floor.py
tests/agent/test_auxiliary_reasoning_field_rejection_retry.py
tests/hermes_cli/test_web_profiles_model_scope.py -j 2 --file-retries 0 -p no:cacheprovider
HERMES_PYTHON=.cache/stt-test-env/Scripts/python.exe:
PASS15 tests/5files,exit0,11.8s,no skips. .cache/aux-readback-green.log.

From apps/desktop, Vitest --project ui model-settings.test.tsx and
stale-aux-dismissal.test.ts --maxWorkers=2: PASS42 tests/2files,exit0.
Final log .cache/aux-readback-ui-final.log. Complete npm run typecheck PASS,exit0;
.cache/aux-readback-typecheck-final.log. Initial test used an unsupported Testing Library
exact option; removed it (role-name matching is already exact), then reran checks.
Scoped Ruff and zero-warning ESLint PASS,exit0. No lint rules or tsconfig widened.

Extended existing real Electron model-speed-policy journey:
HERMES_DESKTOP_PYTHON=.cache/stt-test-env/Scripts/python.exe;
node ../../node_modules/@playwright/test/cli.js test e2e/model-speed-policy.spec.ts
--workers=1 --retries=0 --reporter=list --output=../../.cache/aux-readback-e2e
PASS1 journey,exit0,12.2s overall. .cache/aux-readback-e2e.log.
Actual backend/config routes and loopback model catalog: YAML False displays Off;
opening makes no write; changing Vision's model persists none; reopen still Off.
Previous speed/link/window assertions remain green. No real inference or credentials.
Viewed auxiliary-reasoning-off.png: Off summary/editor visible and unclipped.

Final build: node apps/desktop/scripts/build.mjs,exit0; current-source freshness receipt
verified. .cache/aux-readback-build-final.log. Whitespace check PASS,exit0.

## Attack review / limits
False cannot collapse to inheritance; canonical read/apply/explicit clear covered.
Unknown data does not fail the whole read or become silent inheritance. Two-profile
read/write checks preserve owning scope and siblings. GET leaves saved bytes intact.
Full UI/full lint, remote/live provider, narrow/screen-reader acceptance remain open.
G0 HOLD; whole PR-C/Settings/release not certified. No commit/push/merge.
Next: auxiliary reasoning capability-gating audit, preserving saved overrides.
