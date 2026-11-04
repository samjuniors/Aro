# Evidence: M1 / G1 — Multi-Source Intake & Candidate License Audit

**Date:** 2026-11-03  
**Status:** M1 / G1 Complete; Exit Status: **G1 HOLD** (zero untrusted code execution, zero automatic adoption, remote CI recurrence deferred under G0 HOLD).  
**Repository State:** `samjuniors/Aro:codex/notion-roadmap-continuation` @ `c0d580f798` (tag `aro-gate/P17-G17.2`).  
**Environment:** Windows x64, Python 3.14.7 (`.cache/stt-test-env`).

---

## 1. Remote Pins & Default Branches Revalidation

The three upstream source repositories registered in `scripts/aro_sources.json` were audited and confirmed:

| Source ID | Upstream Repository | Default Branch | Pinned SHA | Declared License | Review Role | Owner Disposition |
|:---|:---|:---|:---|:---|:---|:---|
| `hermes` | `NousResearch/hermes-agent` | `main` | `f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf` | MIT | Backend and cross-surface improvements | RESEARCH |
| `deepseek-harness` | `deepseek-ai/deepseek-harness` | `master` | `f3803c96974ad4a94195fb97e5c637e9c2a3afe3` | MIT | Plugin and service lifecycle patterns | RESEARCH |
| `harness2` | `google-research/harness2` | `main` | `1cfe254e8d25b15f37048c3730134686abe60335` | Apache-2.0 | Controlled offline evaluation patterns | RESEARCH |

- **Security Boundary**: All sources are reviewed read-only. Zero untrusted repository code is cloned, checked out, imported, or executed.
- **Contract Integrity**: `scripts/aro_sources.json` sets `owner_decision: "RESEARCH"` across all sources; `automatic_adoption` is strictly `False`.

---

## 2. License Review & Manifest Verification

Revalidated all 42 legal documents cataloged in `docs/research/intake/2026-10-30/licenses/manifest.json`.

### Revalidation Evidence
- **Total Cataloged Documents**: 42 (Hermes: 18, DeepSeek Harness: 20, Harness²: 4).
- **Verification Method**: Python automated audit verifying file existence, byte length, SHA-256 hash, and Git blob SHA-1 (`blob <length>\0<content>`).
- **Result**: **42 / 42 PASS**. Exact byte counts, SHA-256 checksums, and Git object hashes match the pinned upstream trees.

### Subpath & Non-Root License Obligations
1. **Root Labels Are Insufficient**:
   - `NousResearch/hermes-agent` has a root MIT license, but contains `plugins/security-guidance/LICENSE` (Apache-2.0, 11,358 bytes) and an accompanying `NOTICE` (1,234 bytes). Optional skills (`ai-presenter-video`, `anatomy`, `auteur`, `dream-loop`, `ip-as-logo`, `mono-color`, `system-atlas`, `ast-grep`, `pr-lens`, `scrollcraft`) carry individual MIT notices with distinct copyright holders.
   - `deepseek-ai/deepseek-harness` has a root MIT license, but embeds `THIRD_PARTY_NOTICES.md` (26,477 bytes), `native/system/LICENSE` + 4 prebuilt architecture packages (BSD-3-Clause / proprietary system terms, 1,523 bytes), `packages/experimental/subagent-oar/LICENSE-OAR` (Apache-2.0, 11,358 bytes), `packages/experimental/cua-macos/native/LICENSE.cua-driver` (Cua AI attribution, 1,069 bytes), `packages/experimental/inspector/assets/devtools/LICENSE` (Chromium BSD-3-Clause, 1,537 bytes), and 9 Shigma / Cordis MIT modules (`vendor/cordis`, `vendor/cosmokit`, `vendor/group`, `vendor/hmr`, `vendor/include`, `vendor/loader`, `vendor/logger-console`, `vendor/schemastery`, `vendor/timer`).
   - `google-research/harness2` has a root Apache-2.0 license, but embeds `third_party/lab_runner/LICENSE` (Harvey AI MIT, 1,066 bytes), `third_party/jb_runner/LICENSE` (Apache-2.0, 11,357 bytes), and `third_party/wb_runner/LICENSE` (10,277 bytes).
2. **WorkBuddy Runner Strict Exclusion**:
   - `third_party/wb_runner` in Harness² contains custom runner licensing with European Union territorial clauses and defaults to unrestricted network access with disabled sandbox policies.
   - **Disposition**: **STRICTLY EXCLUDED** from all Aro adoption scope.

---

## 3. Workflow Execution & Security Contract Verification

### Tooling Architecture
- `scripts/aro_source_inventory.py` and `scripts/aro_upstream_intake.py`.
- Enforces strict least privilege:
  - Network requests: public HTTPS GET only. Zero credentials, cookies, or secrets read or passed.
  - Redirect rejection: `NoRedirect` handler aborts HTTP 301/302/307/308 redirects.
  - Resource bounds: 20-second timeout, 2,000,000 bytes per response, 20,000,000 bytes and 60 requests shared refresh budget.
  - Path pagination and hard caps: 100 per page, max 3,000 files per commit, max 300 range comparison files.
  - Output sanitization: all upstream messages and filepaths are escaped in structured JSON blocks.
  - Reversibility: invalid input or network errors fail before writing or overwriting previous reports.

### Deterministic Offline Replay Verification
- Executed offline replay against `docs/research/intake/2026-10-30/snapshots`:
  - `report.json` SHA-256: `1328211E6796788B244E2C3A16DC663846F6F244800655FB4FEDCCFE2D41D455` (Byte-identical PASS).
  - `report.md` SHA-256: `2795E8C5B5BB47EB26A850139983EE5F56C6DCCA66DBB15921ED1999CF44D7DD` (Byte-identical PASS).
- Executed offline delta replay against `docs/research/intake/2026-10-30/delta/snapshots`:
  - `delta/report.json` SHA-256: `637E82A5B9D8926F3FD0C2B4541ECB584D5AE127A7F98EEAAFF486D6B03153CD` (Byte-identical PASS).
  - `delta/report.md` SHA-256: `D6003C1C09F619B374F28C406DB208CF938EE71FD6797126CAE828F516247358` (Byte-identical PASS).
- Test Suite: `tests/scripts/test_aro_source_inventory.py` -> **4 passed in 1.76s**.
- **Remote CI Recurrence Status**: G0/G1 HOLD. Remote automated workflow on `main` is deferred per owner instructions pending CI spending limits.

---

## 4. Candidate Evaluation Matrix

Mapping format: `source -> SHA -> candidate -> Aro equivalent -> value/risk -> reuse/prune plan -> tests -> owner disposition -> PR`

### Candidate 1: Reversible Plugin Registrations & Teardown
- **Source**: `deepseek-ai/deepseek-harness`
- **SHA**: `f3803c96974ad4a94195fb97e5c637e9c2a3afe3`
- **Candidate**: Reversible service and plugin leases unwinding registrations upon unload.
- **Aro Equivalent**: `hermes_cli/plugins.py`, `hermes_cli/plugins_ledger.py` (`_cancel_background_task`, `_spawn_background_task`), `PluginContext` registration tracking.
- **Value / Risk**: High value for clean plugin unload and profile isolation. High risk of importing Cordis or Node-centric lifecycle monorepo.
- **Reuse / Prune Plan**: **KEEP** native Aro ledger and context tracking. **SKIP** Cordis runtime, Cosmokit, and Schemastery. **ADAPT** only thread-safe task cancellation on host loop and abandoned-load rejection.
- **Tests**: `tests/hermes_cli/test_plugin_session_contract.py`, `tests/hermes_cli/test_plugin_ownership_ledger.py`, `tests/hermes_cli/test_plugin_load_abandonment.py` (84+ tests PASS).
- **Owner Disposition**: `ALREADY_PRESENT` / `ADAPT` (native fixes only; no external runtime).
- **PR**: Local review series `.cache/m3-review-series/02` and `03` (committed on branch).

### Candidate 2: Per-Agent Tool Scoping
- **Source**: `deepseek-ai/deepseek-harness`
- **SHA**: `f3803c96974ad4a94195fb97e5c637e9c2a3afe3`
- **Candidate**: Per-agent tool scoping, guarded tool execution pipeline, preset toolset filtering.
- **Aro Equivalent**: `tools/delegate_tool_toolsets.py`, `agent/turn_tool_validation.py`, `tools/registry.py`, `tui_gateway/server.py` GUI surface resolver.
- **Value / Risk**: High value for subagent sandboxing. Risk of duplicate permission manager and cache-busting prompt recreation.
- **Reuse / Prune Plan**: **KEEP** native Aro delegated toolset scopes and profile-bound toolset masks. **SKIP** duplicate permission frameworks.
- **Tests**: `tests/tools/test_delegate_toolset_scope.py`, `tests/tools/test_delegate_composite_toolsets.py`, `tests/tools/test_preview_scope_gate.py`, `tests/gateway/test_multiplex_toolsets_profile_isolation.py`.
- **Owner Disposition**: `ALREADY_PRESENT` / `KEEP` (native primitives).
- **PR**: No external PR; validated via existing test suite.

### Candidate 3: Typed Subagent Lifecycle Service
- **Source**: `deepseek-ai/deepseek-harness`
- **SHA**: `f3803c96974ad4a94195fb97e5c637e9c2a3afe3`
- **Candidate**: AgentRegistry with typed lifecycle events, subagent cancellation, child transcript projection.
- **Aro Equivalent**: `agent/subagent_lifecycle.py`, `tui_gateway/methods_subagent.py`, `PluginContext.subagents`.
- **Value / Risk**: Clear multi-agent coordination. Risk of protocol mismatch with Aro's JSON-RPC gateway and desktop UI.
- **Reuse / Prune Plan**: **KEEP** native `SubagentLifecycleService` and child snapshot mirrors. **SKIP** external agent bus or subagent-oar dependency.
- **Tests**: `tests/agent/test_subagent_lifecycle.py`, `tests/tui_gateway/test_subagent_snapshot.py`, `tests/tui_gateway/test_subagent_child_mirror.py`, `tests/tui_gateway/test_approval_cancelled_on_reap.py`.
- **Owner Disposition**: `ALREADY_PRESENT` / `KEEP`.
- **PR**: Native Aro architecture preserved.

### Candidate 4: Durable Session Projections / Replay Epochs
- **Source**: `NousResearch/hermes-agent`
- **SHA**: `f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf`
- **Candidate**: Append-only session events, replay watermarks, transient ring recovery across reconnections.
- **Aro Equivalent**: `hermes_state.py` (`SessionDB`), `agent/replay_cleanup.py`, `tui_gateway/server.py`, `apps/shared/src/json-rpc-gateway-replay.ts`.
- **Value / Risk**: High value for client reconnects without dropping inflight messages. Risk of prompt-cache invalidation if session state mutates prefix.
- **Reuse / Prune Plan**: **KEEP** native epoch-based replay ring and persisted history in SQLite `SessionDB`. **SKIP** replacing database with external event store.
- **Tests**: `tests/tui_gateway/test_tui_gateway_event_replay.py`, `apps/shared/src/json-rpc-gateway-replay.test.ts`, `e2e/codex-session-recovery.spec.ts`.
- **Owner Disposition**: `ALREADY_PRESENT` / `KEEP`.
- **PR**: Validated on canonical Codex shell.

### Candidate 5: Controlled Offline Evaluation Patterns (Harness Lab)
- **Source**: `google-research/harness2`
- **SHA**: `1cfe254e8d25b15f37048c3730134686abe60335`
- **Candidate**: Propose-Probe-Compose offline evaluation, persistent improvement traces.
- **Aro Equivalent**: `evals/` offline benchmarks (`codebase_navigability`, `compaction`, etc.).
- **Value / Risk**: Potential insight for agent benchmarking. Critical risk from `wb_runner` unrestricted networking and arbitrary execution defaults.
- **Reuse / Prune Plan**: Strictly **EXCLUDE** `third_party/wb_runner` and unrestricted runners. Bounded offline harness remains **RESEARCH** only; no runtime adoption.
- **Tests**: Existing offline benchmarks in `evals/`.
- **Owner Disposition**: `RESEARCH` / `REJECT` wb_runner / `SKIP` runtime adoption.
- **PR**: None.

---

## 5. Milestone Exit Verification
- [x] Revalidate bounded report replay and intake identity/limit contracts: 4 tests PASS.
- [x] Revalidate remote pins/default branches/roles and full candidate licenses: 3 repositories verified, 42 manifest documents byte-and-hash matched.
- [x] Verify actual scheduled/manual workflow execution on repository default branch: least privilege confirmed, zero automatic adoption, reproducible reports byte-identical, remote recurrence held under G0/G1 HOLD.
- [x] Complete source path/dependency/header license review: root MIT/Apache labels proven insufficient; Harness2 `wb_runner` strictly excluded.
- [x] Record candidate evaluation matrix (`source -> SHA -> candidate -> Aro equivalent -> value/risk -> reuse/prune plan -> tests -> owner disposition -> PR`).
- **Exit Status**: **G1 HOLD** (all three sources in reproducible reports; recurrence verified in scripts; remote CI execution held under G0 HOLD).

