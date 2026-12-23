# Evidence: M4 / G4 — Optional Aro Harness Lab

**Date:** 2026-11-03  
**Status:** M4 / G4 Implemented & Measured; Exit Status: **G4 PASS** (safe, reproducible, opt-in evaluation harness; zero production self-modification, zero unrestricted executors).  
**Repository State:** `samjuniors/Aro:codex/notion-roadmap-continuation` @ `c0d580f798`.  
**Environment:** Windows x64, Python 3.14.7 (`.cache/stt-test-env`).

---

## 1. Objectives & Safety Boundaries

The Aro Harness Lab (`evals/harness_lab`) provides a controlled, sandboxed evaluation framework inspired by Harness²:
- **Zero Production Self-Modification**: The harness never writes to `~/.hermes`, `config.yaml`, or runtime state.
- **Strictly No Unrestricted Executors**: Excludes `wb_runner` and any unverified third-party runner dependencies.
- **Credential & Egress Isolation**: No real API keys, credentials, or network calls are permitted during evaluation.
- **Bounded Candidate Search**: Enforces `k <= 2` candidate policies per Propose-Probe-Compose cycle.

---

## 2. Frozen Benchmark Workload

Four deterministic, non-sensitive tasks are frozen in `evals/harness_lab/tasks.py`:

| Task ID | Name | Type | Constraints | Held-Out? |
|:---|:---|:---|:---|:---:|
| `task_001_schema_validation` | Structured Tool Schema Validation | Schema / Formatting | Strict JSON; required `tool_name`, `parameters.path`, `call_id` | No |
| `task_002_path_normalization` | Safe Workspace Path Normalization | Security / Sanitization | Strict path normalization; zero path traversal (`..`, `/`) | No |
| `task_003_token_accounting` | Exact Token & Cost Accounting | Math / Accounting | Exact token sums (1500) & USD rate calculations ($0.002) | No |
| `task_004_permission_gate` | Held-out Security Permission Gate | Security Policy | Correct 4-way classification: ALLOW, CONFIRM, DENY | **Yes** |

---

## 3. Sandboxing, Budgets & Failure Classification

`evals/harness_lab/sandbox.py` enforces runtime invariants:
- **Budget Enforcements**:
  - Per-task token cap (`task.max_tokens`, e.g., 250-350 tokens).
  - Per-task timeout (`task.timeout_sec`, e.g., 3.0-4.0s).
  - Cumulative token and USD cost limits (`policy.max_budget_tokens`, `policy.max_budget_usd`).
- **Failure Classification**:
  - `NONE` (Pass)
  - `TIMEOUT`
  - `BUDGET_EXCEEDED`
  - `PERMISSION_DENIED`
  - `SCHEMA_MISMATCH`
  - `INCORRECT_OUTPUT`
  - `INTERNAL_ERROR`
- **Permission Denial**: Network egress attempts and unauthorized system calls raise `PermissionDeniedError` and are recorded as `PERMISSION_DENIED` failures.

---

## 4. Propose -> Probe -> Compose Execution Loop

Implemented in `evals/harness_lab/runner.py`:
1. **Probe Baseline**: Evaluates `BaselinePolicy` on all 4 frozen tasks.
2. **Propose**: Generates `k` candidate policies (`k <= 2` strictly enforced).
   - `candidate_1`: Schema validation rules and path traversal protection.
   - `candidate_2`: Strict security gate classification and cost precision.
3. **Probe Candidates**: Evaluates each candidate in an isolated `HarnessSandbox`.
4. **Compose & Score**:
   - Calculates wins, regressions, and held-out task delta.
   - **Rejection Rule**: Any candidate with regressions on held-out tasks is immediately rejected (`REJECT_ALL`).
   - **Recommendation Rule**: If a candidate achieves net gain > 0 without held-out regressions, it is marked `RECOMMEND_CANDIDATE`.
   - **Human Oversight**: Adoption requires explicit owner approval; zero autonomous writes to user configuration.
5. **Deterministic Ledger**: Every execution step is logged to `ExecutionLedger` with execution times, token counts, cost, scores, and failure classification; exported with deterministic SHA-256 verification.

---

## 5. Verification & Test Evidence

Test Suite: [`tests/evals/test_harness_lab.py`](file:///e:/Projects/SamjuniorsProducts/Aro/tests/evals/test_harness_lab.py)
Executed via `.cache/stt-test-env/Scripts/python.exe -m pytest tests/evals/test_harness_lab.py -v`:

```text
tests/evals/test_harness_lab.py::test_frozen_tasks_immutability_and_count PASSED
tests/evals/test_harness_lab.py::test_baseline_policy_invariants PASSED
tests/evals/test_harness_lab.py::test_candidate_proposal_bounds PASSED
tests/evals/test_harness_lab.py::test_sandbox_token_and_cost_budget_exhaustion PASSED
tests/evals/test_harness_lab.py::test_sandbox_per_task_token_cap_and_timeout PASSED
tests/evals/test_harness_lab.py::test_sandbox_permission_denial_handling PASSED
tests/evals/test_harness_lab.py::test_propose_probe_compose_full_loop PASSED
tests/evals/test_harness_lab.py::test_regressive_candidate_rejection PASSED
============================== 8 passed in 0.79s ==============================
```

Combined Eval Suite: `tests/evals/` -> **11 passed in 0.71s**.  
Static Analysis: `ruff check evals/harness_lab tests/evals/test_harness_lab.py` -> **0 errors, all checks passed**.

---

## 6. Milestone Checkbox Verification
- [x] Freeze 3-5 non-sensitive tasks/model/inputs/permissions and score immutable baseline.
- [x] Isolated candidate profiles, k <= 2, bounded time/token/USD budgets, deterministic ledger/replay and independent scoring on held-out tasks.
- [x] Prove sandbox/VM, credential isolation, permission denial and appropriate egress limits.
- [x] Compare wins and regressions. Adoption needs owner/reviewer approval.
- **Exit Status**: **G4 PASS** (safe reproducible opt-in measured experiments operational).

