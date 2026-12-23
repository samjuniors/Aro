# Auxiliary reasoning capability audit - 2026-11-03

Verified native Windows, baseline0c9d610b9c, codex/notion-roadmap-continuation.
Existing dirty implementation preserved. No production source edits in this audit.

## Finding
Auxiliary reasoning Select renders unconditionally. Existing main-model controls are
capability-gated, but the auxiliary draft never consults its provider/model capabilities.
Known-false draft metadata still offers all levels. Unknown metadata must remain editable
by existing compatibility intent (inventory.py::_apply_capabilities and model-options.ts).
Saved assignments are not lost by current model changes; preserve that behavior.

Added a parameterized invariant covering known-false and unknown draft capability:
saved High survives model selection and Apply, and unknown capability remains editable.
During reproduction only, known false was required to hide the initial Select;
this failed with the actual Select present. Removed that temporary presentation check
after recording it; retained no-data-loss assertions remain green pending owner choice.

From apps/desktop, node ../../node_modules/vitest/vitest.mjs run --project ui
src/app/settings/model-settings.test.tsx -t 'preserves a saved auxiliary override'
--maxWorkers=2:1failed1passed37skipped,exit1,10.29s.
Log .cache/aux-capability-red.log. This is a component reproduction, not live provider proof.

Final retained suite: same runner, model-settings.test.tsx plus stale-aux-dismissal.test.ts
without -t: PASS44 tests/2files,exit0,18.59s; .cache/aux-capability-ui-green.log.
Scoped ESLint --max-warnings=0 PASS after two blank-line fixes. No current production
behavior was silently changed to make an audit pass.

Mandatory scripts/run_tests.sh tests/hermes_cli/test_inventory_reasoning_caps.py
tests/agent/test_auxiliary_reasoning_catalog_floor.py
tests/agent/test_auxiliary_reasoning_field_rejection_retry.py -j 2 --file-retries 0
-p no:cacheprovider, HERMES_PYTHON=.cache/stt-test-env/Scripts/python.exe:
PASS14 tests/3files,exit0,6.1s,no skips. .cache/aux-capability-backend.log.
These cover catalog precedence, supported-reasoning metadata and wire recovery using
existing fixtures; no live provider/catalog network acceptance is claimed.

## Disposition and attack review
Proposal: docs/research/38-auxiliary-reasoning-capabilities.md. Known-false gets an honest
metadata note and explicit disclosure action; unknown/true remains editable. Retain
saved High/Off/inherit, task/provider/model scope, profile routing and explicit override.
Attack cases: wrong main capability avoided by draft lookup; stale false metadata can
be overridden explicitly; hiding cannot clear a saved override. Backend mandatory-reasoning
floor/disable policy remains separate. No inference or runtime policy changes.
Full types/build/Electron/full suites not rerun for test/docs-only audit. Implementation
acceptance remains pending, including real UI/profile/focus checks. G0 HOLD; release open.
