# Model speed presentation reproduction and proposal - 2026-11-03

Verified native Windows, baseline 0c9d610b9c, codex/notion-roadmap-continuation.
Existing dirty work preserved. No production source, settings or backend changes.

Reproduction: two parameterized cases loaded persisted auto/cold, waiting for the
ModelSettings switch. A temporary desired-presentation assertion rejected unchecked;
both failed with actual aria-checked=false. That temporary assertion was removed;
the two retained cases assert no save/config mutation when Settings opens.
Red command: from apps/desktop, node ../../node_modules/vitest/vitest.mjs run --project ui
src/app/settings/model-settings.test.tsx -t 'preserves the saved' --maxWorkers=2
Result: 2 failed,34 skipped; exit1,8.19s. .cache/model-speed-presentation-red.log.

Final retained suite: same runner, model-settings.test.tsx without -t.
PASS36 tests,exit0,15.31s. .cache/model-speed-presentation-green.log.
ESLint src/app/settings/model-settings.test.tsx --max-warnings=0: PASS,exit0.
Mandatory scripts/run_tests.sh tests/agent/test_fast_mode_auto.py -j1 --file-retries0
-p no:cacheprovider (actual separate argv: -j 1 --file-retries 0), using existing
PM-built .cache/stt-test-env/Scripts/python.exe: PASS5 tests,exit0,3.0s,no skips.
Log .cache/model-speed-presentation-backend.log. No live provider/API/audio work.

Proposed design: docs/research/37-model-speed-presentation.md. Read-only Automatic /
First turn labels for bounded modes with a link to existing Advanced/Runtime editor;
keep static-mode switch and backend behavior. Not yet owner-approved or implemented.
Attack checks: viewing preserves policy/window; backend bounded windows remain active;
Advanced field already enumerates both policies. Profile link, keyboard, real Electron,
translations and screenshot acceptance belong to the implementation, not this proposal.
Full typecheck/build/full suites not rerun for this test/docs-only slice.
No commits/push/merge/deletion. G0 and whole Settings/release gates remain HOLD/open.
