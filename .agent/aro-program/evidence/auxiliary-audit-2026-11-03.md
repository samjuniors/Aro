# Auxiliary provider/reasoning audit - 2026-11-03

Verified native Windows; codex/notion-roadmap-continuation; HEAD0c9d610b9c.
Existing dirty work preserved. No production or tracked test edits in this audit.

## Consumer and inheritance map
- ModelSettings auxiliary rows -> getAuxiliaryModels -> GET /api/model/auxiliary,
  scoped config read. Change seeds saved provider/model/effort; missing effort maps
  to __inherit__; Apply sends null for inherit, otherwise the selected effort string.
- POST /api/model/set distinguishes omitted versus explicit null with model_fields_set.
  _apply_aux_assignment_sync preserves omitted effort, clears explicit null, canonicalizes
  a supplied value via parse_reasoning_effort. Endpoint/provider assignment remains owned
  by the existing mutation path. Set to main omits effort, intentionally preserving it;
  Reset all explicitly clears overrides. Do not conflate these two actions.
- Runtime _resolve_task_provider_model: explicit args > auxiliary task config > auto.
  main provider alias resolves through actual configured main provider; auto model is
  a sentinel, never a wire model ID. Credentials/endpoints use the existing resolver.
- _get_auxiliary_task_config uses owning config and plugin task defaults; built-in
  defaults come from DEFAULT_CONFIG. _get_task_extra_body folds scalar effort into
  reasoning using parse_reasoning_effort, unless extra_body.reasoning already wins.
  MoA is excluded because its effort lives per preset slot. Transport floor/rejection
  handling remains backend-owned. Absence clears a task override; this audit does not
  assert that every auxiliary consumer resolves to the main model's effective effort.

## Reproduced gap
hermes_cli/web_routers/models.py:237 uses str(slot_cfg.get("reasoning_effort") or "")
or None. This loses False. Runtime agent/auxiliary_client.py::_get_task_extra_body
preserves it as {reasoning: {enabled: false}}. ModelSettings beginAuxiliaryEdit maps
the route's null to inherit, and applyAuxiliaryDraft sends null, deleting the override.
Original intent verified: git log -1 -p -S 'reasoning_effort": str(slot_cfg' --
hermes_cli/web_routers/models.py; commit1d33a4fee6 explicitly preserves omitted/null
semantics and delegates levels to the shared parser. Preserve that feature.

Real reproduction: .cache/stt-test-env/Scripts/python.exe .cache/auxiliary-read-audit.py
PASS diagnostic exit0,2.31s; log .cache/auxiliary-read-audit.log. Authenticated TestClient,
actual temp YAML files, config/profile scopes, multiplex on, no provider request.
Observed Alpha->Beta->Alpha:
- alpha: GET effort null; runtime reasoning enabled=false.
- beta: GET high; runtime enabled=true,effort=high.
- alpha: GET null again; runtime enabled=false.
- Simulated Apply with Alpha's readback null: Alpha override absent afterward; Beta high.
Initial fixture put profiles under the wrong custom-root path (404); corrected to the
actual default-home root before accepting this result. All writes stayed in temp dirs.

## Existing tests
Frontend Vitest --project ui model-settings.test.tsx stale-aux-dismissal.test.ts,
--maxWorkers=2: PASS41 tests/2files,exit0,15.37s. .cache/auxiliary-audit-ui.log.
Mandatory scripts/run_tests.sh tests/hermes_cli/test_aux_assignment_reasoning_effort.py
tests/agent/test_auxiliary_reasoning_floor.py tests/agent/test_auxiliary_reasoning_catalog_floor.py
tests/agent/test_auxiliary_reasoning_field_rejection_retry.py
tests/hermes_cli/test_web_profiles_model_scope.py -j 2 --file-retries 0 -p no:cacheprovider
using HERMES_PYTHON=.cache/stt-test-env/Scripts/python.exe:
PASS14 tests/5files,exit0,11.9s,no skips. .cache/auxiliary-audit-backend.log.
These passes do not cover false GET readback; that is the demonstrated missing contract.

## Disposition / limits
Next: implement proposed ADR0024 after owner selection; canonical display-only readback,
shared parser, real profile/round-trip regression. No runtime policy/config migration.
Attack findings: false loss reproduced; profile isolation remained intact; strict write
validation cannot safely replace display projection for unknown values. Unsupported-model
effort presentation, full inheritance-copy accuracy and live providers remain follow-ups.
No full typecheck/build/Electron/full-suite rerun for audit/docs only. G0 HOLD; release open.
