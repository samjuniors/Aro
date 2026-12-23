# Local continuation - repository readiness and memory settings, 2026-11-02

Baseline: 0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce, Windows x64.
Branch: codex/notion-roadmap-continuation. Owner approved continued local work and
answered "Not yet - continue local work" for Actions account eligibility.

## G0 diagnosis finished; gate HOLD
Read-only authenticated GitHub REST responses (existing Git credential, no secret output):
- repository: private=true; default_branch=AroMain (old main-default notes are historical).
- branches/AroMain: protected=false; SHA matches baseline.
- protection and rules/branches endpoints: HTTP 403; no protection configured/changed here.
- check-runs/125186530944/annotations: failed payments or insufficient spending limit
  prevented job startup. CI run 41418024299 has no Detect affected areas steps/log blob.
- Current CI failure is account execution eligibility, not a reproduced source test error.
Owner must resolve account eligibility and effective protection; no billing/visibility change.

## Four memory-setting backend traces finished
UI constants.ts:750-753 lists the keys; config-subpages.ts maps memory.* to persistent.
ConfigSettings autosave -> api/config.ts saveHermesConfig -> profile-bound REST PUT
/api/config -> web_routers/config_env.py:118 strict read/mutation lock/deep merge/save.
CLI shares config loader/get/set; TUI reads full config; Web shares REST.

- memory.memory_enabled and memory.user_profile_enabled:
  config_defaults.py:1315-1316 -> memory_tool.py:266-283 normalized flags ->
  agent_init.py:1348-1360 owning agent store construction -> MemoryStore.target_enabled.
  memory_tool.py:287-304 uses flags for availability/target-specific write denial.
  Both stores off strips built-in memory; independently enabled targets remain usable.
  External provider tools are a separate integration and are not automatically removed.
- memory.memory_char_limit and memory.user_char_limit:
  config_defaults.py:1321-1322 -> agent_init.py:1355-1356 and
  memory_tool.py:47-60 for no-live-agent load -> memory_tool_store.py:223-224 target limits.
  Mutation/locking paths :245-297 check edits; load :133-164 warns on oversized existing
  files and keeps data intact. This is NOT silent truncation.
- memory_tool_store.py:463-466 returns the frozen load-time prompt snapshot;
  mid-session memory edits do not mutate the cached prefix.
Disposition: KEEP runtime behavior; presentation simplification only remains a candidate.
No key/default/data/permission or prompt mutation was made.

## Test regression found and fixed
Initial mandatory runner: 3 files, 80 passed, 2 failed, 1 skipped; exit 1, 21.4s.
Both failures assert POSIX stat mode 0600 on native Windows, which reports 0666.
Original intent verified with git log -1 -p -S
test_new_lock_file_is_owner_only_under_permissive_umask (c445987559).
Added only @pytest.mark.platforms("posix") to these two host-specific tests.
No production file-lock implementation or assertions were weakened/changed.

Green command:
`bash scripts/run_tests.sh tests/tools/test_memory_tool.py tests/agent/test_builtin_memory_disabled_surface.py tests/agent/test_skip_memory_store.py -j 2 --file-retries 0 -p no:cacheprovider`
PASS: 80 tests / 3 files, 0 failed, 3 skipped, 16.5s; runner exit 0.
The skips are the two POSIX permission tests plus unavailable O_NOFOLLOW.
Linux/macOS execution of those permission checks remains NOT RUN locally.
Logs: .cache/roadmap-memory-validation.log and .cache/roadmap-memory-validation-green.log.
The final run disables pytest's disk cache after concurrent cache-write warnings in the
first run; test execution and per-file isolation remain active.

Limits: this verifies exercised backend memory contracts, not full UI interaction,
live provider acceptance or every profile permutation. Full settings inventory remains
incomplete; four rows now identify tests and backend behavior explicitly.
Next: current-head Settings Appearance/config/search/navigation regression verification.

## Current-head Settings component gate
From apps/desktop, Node v24.20.0 (satisfies declared ^24.11.0 engine):
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/appearance-settings.extra-slot.test.tsx src/app/settings/config-settings.test.tsx src/app/settings/subpages.test.ts src/app/settings/settings-search.test.ts src/app/settings/credential-navigation.test.ts --maxWorkers=2
PASS: 17 tests across 5 files, exit 0, 35.92s. Appearance resolver reachability,
config autosave and Aro/legacy backup import, subpage/search and credential redirects.
React act warnings occur in config-settings tests; no assertion failure. Not E2E proof.
Log: .cache/roadmap-settings-validation.log. No UI source changed.
Ruff: PASS (exit 0) on tests/tools/test_memory_tool.py using PM's actual test interpreter.
Initial run-in-hermes-env python selected the bootstrap interpreter without Ruff;
reran with the existing managed test environment, no dependency install required.

## Current-source real Electron Settings gate
Build: bash scripts/run-in-hermes-env node apps/desktop/scripts/build.mjs; exit 0.
Renderer built in 1m21s; complete wrapper 127.79s. This is a DIRTY local acceptance
build (docs/test changes), not a publishable signed release or complete typecheck.
Build log: .cache/roadmap-desktop-build.log.

Original journey failed at Settings button (30s locator timeout, 1.6m overall).
Screenshot/accessibility tree showed current Codex shell with profile-menu navigation.
Verified CodexProfileMenu and existing palette-shell journey use menuitem Settings.
Updated only the existing settings-appearance.spec.ts: profile menu entry, fixed
data-aro-shell contract instead of removed selectable data-design, current Appearance heading.
Kept palette switch, keyboard density/motion, persisted reload, route, native exported
aro-config.json and valid JSON model, desktop/narrow screenshot assertions.

From apps/desktop:
node ../../node_modules/@playwright/test/cli.js test e2e/settings-appearance.spec.ts --workers=1 --retries=0 --reporter=list
PASS: 1 real Electron test, 21.1s overall, runner exit 0. Local isolated home/user-data/
AppData and real backend, synthetic loopback provider; no real inference credentials.
Log: .cache/roadmap-settings-electron-current.log; initial failure preserved separately.
Narrow screenshot viewed: Appearance controls and heading remain visible in 720x800;
other journeys/screen readers/offline/remote/package acceptance not inferred from it.
Screenshots/traces: apps/desktop/test-results/settings-appearance-Appear-44c19-s-and-exports-an-Aro-backup/.
E2E TypeScript: tsc -p tsconfig.e2e.json --noEmit, exit 0.
Changed-file ESLint: initially exposed missing import-group spacing; corrected blank line,
then eslint e2e/settings-appearance.spec.ts --max-warnings=0, exit 0.
No product UI/runtime file changed by this continuation.

## Three output-limit backend traces
config_defaults.py:557 -> tool_output_limits.py:34-64 (positive integer normalization,
profile-home-keyed cache) -> terminal_tool_result.py:151-154 head/tail truncation;
file_operations_common.py:289-297 pagination clamp; file_operations.py:486-501 line cap.
Legacy max_bytes currently reaches a character-budget algorithm, not a byte counter;
record existing semantics, do not rename persisted keys or change Unicode behavior by assumption.
Command: bash scripts/run_tests.sh tests/tools/test_tool_output_limits.py tests/tools/test_tool_output_truncate.py tests/tools/test_terminal_truncation_spill.py tests/tools/test_file_read_guards.py -j 2 --file-retries 0 -p no:cacheprovider
PASS: 46 tests / 4 files, 0 failed, 14 Linux-specific skips, exit 0, 21.9s.
Log: .cache/roadmap-output-limits.log. Mocked config/backend seams are not real
multi-host terminal E2E. Inventory marks UI/live-backend acceptance pending.

## Private-URL backend trace
config_defaults security flag -> url_safety.py:144-174 active config reader and legacy
override -> is_safe_url/async_is_safe_url :339-411, web_tools.py:406.
Real temporary profile config tests cover scoped policy. Private-IP opt-out does not
disable metadata-address blocking. Existing environment/legacy compatibility was preserved.
Command: bash scripts/run_tests.sh tests/tools/test_url_safety.py -j 1 --file-retries 0 -p no:cacheprovider
PASS: 72 tests / 1 file, 0 failed, no skips, exit 0, 6.7s.
Log: .cache/roadmap-url-safety.log. DNS/network seams are mocked; not a live network audit.

## Continuation summary
215 backend/component assertions passed plus 1 real Electron journey in this continuation
(80 memory + 17 Settings + 46 output + 72 URL). Host skips are explicit above.
Eight inventory rows gained backend/test evidence; whole inventory and G0/G2/release
are NOT complete. Production source unchanged; test-only fixes remain uncommitted.
Next local slice: dynamic memory-provider and terminal-backend consumer/contract inventory.
