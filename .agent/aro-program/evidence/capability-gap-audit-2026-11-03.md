# Capability gap audit & five-candidate revalidation - 2026-11-03

Baseline: `codex/notion-roadmap-continuation` @ `0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce`; Windows 11.
Preserved all existing uncommitted work across Settings, onboarding, and prior audit slices.

## Audit & Verification Results

Revalidated the five capability candidates from `docs/research/36-three-source-intake.md` against current consolidated Aro codebase:

1. **Reversible registrations & teardown**:
   - Tests: `tests/hermes_cli/test_plugin_load_abandonment.py` (2), `tests/hermes_cli/test_plugin_ownership_ledger.py` (27), `tests/tui_gateway/test_plugin_rpc_profile_contract.py` (2).
   - Findings: Tracked registration leases, `on_unload` cleanup, supervised `spawn_task`, and real two-profile RPC home binding are fully implemented and verified.
   - Disposition: **KEEP** native primitives. **SKIP** external runtime/framework import (no Cordis).
2. **Per-agent tool scoping**:
   - Tests: `tests/tools/test_delegate_toolset_scope.py` (2), `tests/tools/test_delegate.py` (71).
   - Findings: Subagent toolset restriction, profile-bound pins, permission inheritance, and session-source gating operate cleanly without privilege leakage.
   - Disposition: **KEEP** native delegated tool scoping. **SKIP** duplicate permission framework.
3. **Typed subagent lifecycle**:
   - Tests: `tests/agent/test_subagent_lifecycle.py` (4), `tests/tools/test_subagent_steer.py` (30), `tests/tui_gateway/test_subagent_child_mirror.py` (9), `tests/tui_gateway/test_subagent_snapshot.py` (8).
   - Findings: `AgentRegistry`, child session projection, real-time tailing, interactive steering, and cancellation settlement are fully functional.
   - Disposition: **KEEP** native lifecycle service. **SKIP** duplicate agent registry or external event store.
4. **Durable session projections & replay**:
   - Tests: `tests/agent/test_replay_cleanup.py` (6), `tests/agent/test_stale_replay_prune.py` (13), `tests/tui_gateway/test_tui_gateway_event_replay.py` (15).
   - Findings: Replay epoch tracking, history recovery, cache-safe immutable requests, and stale replay cleanup are completely proven.
   - Disposition: **KEEP** native SQLite/SessionDB and replay cleanup. **SKIP** database replacement.
5. **Bounded harness experiments**:
   - Findings: Optional isolated evaluation lab remains **RESEARCH** (F-M4/G4). No production optimizer, executor dependency, or external runner adopted.
   - Disposition: **SKIP for runtime change set**.

## Test Execution Summary

Executed via `scripts/run_tests.sh` with `HERMES_PYTHON=.cache/stt-test-env/Scripts/python.exe` and 2 parallel workers:
- **12 files, 189 tests passed, 0 failed (100% complete) in 49.0s**.
- Zero regressions demonstrated on the current consolidated HEAD.

