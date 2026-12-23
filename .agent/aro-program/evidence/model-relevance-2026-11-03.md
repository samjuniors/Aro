# Model/provider-relevance audit - 2026-11-03

Verified native Windows; codex/notion-roadmap-continuation; baseline 0c9d610b9c.
Existing dirty work preserved. Bounded audit of main-model reasoning/speed defaults;
not completion of all PR-C or Settings acceptance. No runtime or test edits.

## Verified consumer map
- ModelSettings reads info/options/auxiliary/MoA independently with Promise.allSettled;
  model-info failure leaves config-backed sections available. Profile epochs reject
  stale catalog responses, and scopeProfile travels with requests.
- src/api/models.ts -> profile/capabilityScoped -> web_routers/models.py -> scoped
  picker context -> inventory.py::_apply_capabilities. Shared backend metadata owns
  reasoning/speed support. No second Settings vendor capability table is needed.
- Applied mainModel, not an unapplied draft, selects mainCaps. Known false hides the
  respective control. Unknown reasoning remains editable; unknown fast stays hidden.
  KEEP this existing compatibility contract; hiding never deletes stored defaults.
- agent.reasoning_effort: ModelSettings.writeAgentDefault sends a sparse profile-owned
  PUT /api/config; config_env.py deep-merges under mutation lock. Runtime resolution
  is hermes_constants.resolve_reasoning_config: per-model reasoning_overrides precede
  this global default; false/none/disabled preserve explicit disable. Unset remains
  resolver-owned. Shared UI medium fallback matches the backend fallback without a write.
  CLI/gateway/TUI/cron reuse that reasoning chokepoint; wire clamping stays in backend.
- agent.service_tier: same sparse PUT -> profile config -> tui_gateway/server.py and
  gateway/run_config_loaders.py -> agent.fast_mode.parse_service_tier. fast/priority/on
  resolve priority; ultrafast stays distinct; auto/cold are bounded-time policies.
  effective_request_overrides modifies request parameters without rebuilding prompts.
- Main-model apply uses setMainModelAssignment, preserving selection confirmation,
  configured endpoints and explicit profile routing. KEEP existing assignment APIs.

## Open presentation question
ModelSettings.isFastTier recognizes fast/priority/on/ultrafast. Persisted auto/cold
render the simple Fast switch unchecked even though runtime bounded policies remain
active. Opening Settings does not rewrite them; toggling deliberately writes fast/normal.
Next: reproduce this presentation with saved auto/cold, then prepare a scoped proposal
using the existing control/Advanced boundary. No backend mode removal or automatic
normalization is approved. Per-model reasoning overrides can likewise supersede a
profile default; default copy must not claim an effective runtime verdict.

## Fresh validation
From apps/desktop: node ../../node_modules/vitest/vitest.mjs run --project ui
src/app/settings/model-settings.test.tsx src/app/settings/fallback-models-field.test.tsx
src/app/settings/settings-search.test.ts src/app/settings/subpages.test.ts --maxWorkers=2
PASS: 47 tests / 4 files, exit 0, 14.18s. Log .cache/model-relevance-ui.log.

HERMES_PYTHON=.cache/stt-test-env/Scripts/python.exe; scripts/run_tests.sh
tests/hermes_cli/test_web_profiles_model_scope.py
tests/hermes_cli/test_model_options_read_path_catalogs.py tests/agent/test_fast_mode_auto.py
tests/agent/test_unset_reasoning_effort_default.py -j 2 --file-retries 0 -p no:cacheprovider
PASS: 15 tests / 4 files, exit 0, 8.2s; no skips. Log .cache/model-relevance-backend.log.
Profile tests exercise authenticated real routes/config files A-to-B-to-A; provider
validation probes remain stubbed. No real inference or live provider claims.

Attack review: existing contracts cover stale profile/catalog responses, sparse writes,
cross-profile persistence and unavailable metadata. Advanced speed-mode presentation
remains open. Build/typecheck/lint/Electron/full suites not rerun for documentation-only
work. Live providers, full PR-C/G2/release remain unverified; G0 HOLD.
