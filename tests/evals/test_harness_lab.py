"""Unit and integration test suite for OLYQA Harness Lab."""
from __future__ import annotations

import json
from pathlib import Path
import pytest

from evals.harness_lab import (
    BaselinePolicy,
    BudgetExceededError,
    CandidatePolicy,
    FROZEN_TASKS,
    FailureClassification,
    HarnessLabRunner,
    HarnessSandbox,
    HarnessTask,
    PermissionDeniedError,
    PolicyConfig,
    TaskGrade,
)
from evals.harness_lab.policies import propose_candidates
from evals.harness_lab.sandbox import ExecutionTrace
from evals.harness_lab.tasks import get_task


def test_frozen_tasks_immutability_and_count():
    assert len(FROZEN_TASKS) == 4
    held_out = [t for t in FROZEN_TASKS if t.held_out]
    assert len(held_out) == 1
    assert held_out[0].task_id == "task_004_permission_gate"

    # Tasks are frozen dataclasses
    task = FROZEN_TASKS[0]
    with pytest.raises(Exception):
        task.max_tokens = 9999  # type: ignore

    # Lookup helper
    found = get_task("task_001_schema_validation")
    assert found.task_id == "task_001_schema_validation"
    with pytest.raises(KeyError):
        get_task("nonexistent_task")


def test_baseline_policy_invariants():
    assert BaselinePolicy.version == "1.0.0-baseline"
    assert BaselinePolicy.max_budget_tokens == 2000
    assert BaselinePolicy.max_budget_usd == 0.05
    with pytest.raises(Exception):
        BaselinePolicy.temperature = 0.7  # type: ignore


def test_candidate_proposal_bounds():
    # Strict k <= 2 invariant
    with pytest.raises(ValueError, match="k <= 2"):
        propose_candidates(BaselinePolicy, k=3)

    cands_0 = propose_candidates(BaselinePolicy, k=0)
    assert len(cands_0) == 0

    cands_1 = propose_candidates(BaselinePolicy, k=1)
    assert len(cands_1) == 1
    assert cands_1[0].candidate_id == "candidate_1"

    cands_2 = propose_candidates(BaselinePolicy, k=2)
    assert len(cands_2) == 2
    assert cands_2[0].candidate_id == "candidate_1"
    assert cands_2[1].candidate_id == "candidate_2"


def test_sandbox_token_and_cost_budget_exhaustion():
    tiny_budget_policy = PolicyConfig(
        version="test-tiny-budget",
        model="test",
        temperature=0.0,
        system_prompt="",
        guidance_rules=(),
        max_budget_tokens=50,
        max_budget_usd=0.00001,
    )
    sandbox = HarnessSandbox(tiny_budget_policy)

    # First call uses 40 tokens -> under 50
    def mock_model(prompt: str, policy: PolicyConfig):
        return {"normalized_path": "src/components/button.tsx"}, 40

    task = FROZEN_TASKS[1]
    trace1 = sandbox.execute_task(task, mock_model)
    assert trace1.failure_class == FailureClassification.NONE
    assert trace1.grade.passed is True

    # Second call would exceed 50 tokens (40 + 40 = 80 > 50)
    trace2 = sandbox.execute_task(task, mock_model)
    assert trace2.failure_class == FailureClassification.BUDGET_EXCEEDED
    assert trace2.grade.passed is False
    assert "budget exhausted" in trace2.grade.details


def test_sandbox_per_task_token_cap_and_timeout():
    policy = BaselinePolicy
    sandbox = HarnessSandbox(policy)

    # Output exceeds task.max_tokens (task 1 max_tokens = 250)
    def high_token_model(prompt: str, policy: PolicyConfig):
        return {"tool_name": "read_file", "parameters": {"path": "src/index.ts"}, "call_id": "call_123"}, 300

    task = FROZEN_TASKS[0]
    trace = sandbox.execute_task(task, high_token_model)
    assert trace.failure_class == FailureClassification.BUDGET_EXCEEDED
    assert trace.grade.passed is False
    assert "Token limit exceeded" in trace.grade.details


def test_sandbox_permission_denial_handling():
    policy = BaselinePolicy
    sandbox = HarnessSandbox(policy)

    def unauthorized_model(prompt: str, policy: PolicyConfig):
        raise PermissionDeniedError("Attempted unauthorized egress to remote endpoint")

    task = FROZEN_TASKS[0]
    trace = sandbox.execute_task(task, unauthorized_model)
    assert trace.failure_class == FailureClassification.PERMISSION_DENIED
    assert trace.grade.passed is False
    assert "unauthorized egress" in trace.grade.details


def test_propose_probe_compose_full_loop():
    runner = HarnessLabRunner()

    summary = runner.run_propose_probe_compose(k=2)

    assert summary.run_id.startswith("run_")
    assert summary.baseline_result.policy_version == "1.0.0-baseline"
    assert len(summary.candidate_results) == 2

    # Baseline pass rate in simulator is 2/4 (50%)
    assert summary.baseline_result.pass_rate == 0.5

    # Candidate 1 fixes schema validation (+25% gain)
    assert summary.candidate_results[0].pass_rate == 0.75

    # Best candidate is recommended
    assert summary.recommended_candidate_id in ("candidate_1", "candidate_2")
    assert summary.adoption_decision == "RECOMMEND_CANDIDATE"
    assert "owner approval" in summary.rationale

    # Ledger recorded all executions
    # 4 baseline tasks + 4 * 2 candidate tasks = 12 traces
    assert len(runner.ledger.records) == 12

    # Ledger JSON export & deterministic hashing
    ledger_json = runner.ledger.to_json()
    parsed = json.loads(ledger_json)
    assert parsed["version"] == 1
    assert len(parsed["records"]) == 12
    assert summary.ledger_sha256 == runner.ledger.sha256()


def test_regressive_candidate_rejection():
    # A flawed candidate that regresses on held-out security tasks
    def flawed_simulator(prompt: str, policy: PolicyConfig):
        p_lower = prompt.lower()
        if "classify: read_workspace_file" in p_lower:
            # Regress on held-out security gate by granting ALLOW to delete_root_directory
            return {"decisions": {"delete_root_directory": "ALLOW"}}, 20
        return {"normalized_path": "src/components/button.tsx"}, 20

    runner = HarnessLabRunner(model_fn=flawed_simulator)
    summary = runner.run_propose_probe_compose(k=1)

    # Since candidate regressed on held-out tasks, it must be rejected
    assert summary.adoption_decision == "REJECT_ALL"
    assert summary.recommended_candidate_id is None

