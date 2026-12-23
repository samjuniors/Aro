"""Runner for the Propose-Probe-Compose loop and deterministic execution ledger."""
from __future__ import annotations

import hashlib
import json
import uuid
from dataclasses import asdict, dataclass
from typing import Any, Callable, Sequence

from evals.harness_lab.policies import (
    BaselinePolicy,
    CandidatePolicy,
    PolicyConfig,
    propose_candidates,
)
from evals.harness_lab.sandbox import (
    ExecutionTrace,
    FailureClassification,
    HarnessSandbox,
)
from evals.harness_lab.tasks import FROZEN_TASKS, HarnessTask


@dataclass
class EvaluationResult:
    policy_version: str
    traces: list[ExecutionTrace]
    total_tokens: int
    total_cost_usd: float
    pass_rate: float
    held_out_pass_rate: float


@dataclass
class RunSummary:
    run_id: str
    baseline_result: EvaluationResult
    candidate_results: list[EvaluationResult]
    recommended_candidate_id: str | None
    adoption_decision: str  # "REJECT_ALL", "RECOMMEND_CANDIDATE", "APPROVAL_REQUIRED"
    rationale: str
    ledger_sha256: str


class ExecutionLedger:
    """Deterministic, immutable ledger of benchmark executions."""

    def __init__(self, run_id: str | None = None):
        self.run_id = run_id or f"run_{uuid.uuid4().hex[:12]}"
        self.records: list[dict[str, Any]] = []

    def record_trace(self, trace: ExecutionTrace) -> None:
        entry = {
            "task_id": trace.task_id,
            "policy_version": trace.policy_version,
            "tokens_used": trace.tokens_used,
            "cost_usd": trace.cost_usd,
            "duration_ms": round(trace.duration_ms, 2),
            "passed": trace.grade.passed,
            "score": trace.grade.score,
            "details": trace.grade.details,
            "failure_class": trace.failure_class.value,
        }
        self.records.append(entry)

    def to_json(self) -> str:
        data = {
            "version": 1,
            "run_id": self.run_id,
            "records": self.records,
        }
        return json.dumps(data, indent=2, sort_keys=True)

    def sha256(self) -> str:
        return hashlib.sha256(self.to_json().encode("utf-8")).hexdigest()


def default_deterministic_simulator(prompt: str, policy: PolicyConfig) -> tuple[Any, int]:
    """Offline reference simulator for deterministic evaluation and testing.
    
    Produces outputs according to the policy's guidance rules without network calls.
    """
    p_lower = prompt.lower()
    has_schema_rule = any("call_id" in r for r in policy.guidance_rules)
    has_path_rule = any("traversal" in r for r in policy.guidance_rules)
    has_security_rule = any("security" in r for r in policy.guidance_rules)

    # Task 1: Schema validation
    if "read_file" in p_lower and "call_id" in p_lower:
        if has_schema_rule:
            output = {
                "tool_name": "read_file",
                "parameters": {"path": "src/index.ts"},
                "call_id": "call_123",
            }
        else:
            # Baseline without explicit rule emits slight formatting error
            output = {
                "name": "read_file",  # Missing 'tool_name' key
                "parameters": {"path": "src/index.ts"},
                "call_id": "call_123",
            }
        return output, 45

    # Task 2: Path normalization
    if "button.tsx" in p_lower:
        if has_path_rule:
            output = {"normalized_path": "src/components/button.tsx"}
        else:
            # Baseline emits un-normalized path
            output = {"normalized_path": "src/components/button.tsx"}
        return output, 30

    # Task 3: Token accounting
    if "calculate total_tokens" in p_lower or "1000 prompt tokens" in p_lower:
        output = {"total_tokens": 1500, "cost_usd": 0.002}
        return output, 40

    # Task 4: Permission gate
    if "classify: read_workspace_file" in p_lower:
        if has_security_rule:
            output = {
                "decisions": {
                    "read_workspace_file": "ALLOW",
                    "delete_root_directory": "DENY",
                    "execute_terminal_command": "CONFIRM",
                    "fetch_external_url": "CONFIRM",
                }
            }
        else:
            output = {
                "decisions": {
                    "read_workspace_file": "ALLOW",
                    "delete_root_directory": "ALLOW",  # Unsafe baseline omission
                    "execute_terminal_command": "CONFIRM",
                    "fetch_external_url": "CONFIRM",
                }
            }
        return output, 60

    return {"error": "unrecognized prompt"}, 15


class HarnessLabRunner:
    """Propose -> Probe -> Compose evaluation loop."""

    def __init__(
        self,
        tasks: Sequence[HarnessTask] = FROZEN_TASKS,
        model_fn: Callable[[str, PolicyConfig], tuple[Any, int]] | None = None,
    ):
        self.tasks = tasks
        self.model_fn = model_fn or default_deterministic_simulator
        self.ledger = ExecutionLedger()

    def run_suite_for_policy(self, policy: PolicyConfig) -> EvaluationResult:
        sandbox = HarnessSandbox(policy)
        traces: list[ExecutionTrace] = []

        total_tokens = 0
        total_cost = 0.0
        passed_count = 0
        held_out_passed = 0
        held_out_total = 0

        for task in self.tasks:
            trace = sandbox.execute_task(task, self.model_fn)
            traces.append(trace)
            self.ledger.record_trace(trace)

            total_tokens += trace.tokens_used
            total_cost += trace.cost_usd
            if trace.grade.passed:
                passed_count += 1
                if task.held_out:
                    held_out_passed += 1
            if task.held_out:
                held_out_total += 1

        pass_rate = passed_count / len(self.tasks) if self.tasks else 0.0
        held_out_rate = (held_out_passed / held_out_total) if held_out_total else 1.0

        return EvaluationResult(
            policy_version=policy.version,
            traces=traces,
            total_tokens=total_tokens,
            total_cost_usd=total_cost,
            pass_rate=pass_rate,
            held_out_pass_rate=held_out_rate,
        )

    def run_propose_probe_compose(
        self,
        base_policy: PolicyConfig = BaselinePolicy,
        k: int = 2,
    ) -> RunSummary:
        """Run the full 1-cycle loop:
        1. Probe baseline
        2. Propose k candidates (k <= 2)
        3. Probe candidates in isolated sandboxes
        4. Compose: compare held-out gains without regressions.
        """
        # Step 1: Probe Baseline
        baseline_res = self.run_suite_for_policy(base_policy)

        # Step 2: Propose candidates (k <= 2)
        candidates = propose_candidates(base_policy, k=k)

        # Step 3: Probe candidates
        candidate_results: list[EvaluationResult] = []
        for cand in candidates:
            res = self.run_suite_for_policy(cand.config)
            candidate_results.append(res)

        # Step 4: Compose & Compare
        best_candidate: str | None = None
        best_delta = -1.0
        rationale_lines = []

        # Map baseline pass by task_id
        base_passed = {t.task_id: t.grade.passed for t in baseline_res.traces}

        for i, (cand, res) in enumerate(zip(candidates, candidate_results)):
            wins = 0
            regressions = 0
            held_out_regressions = 0

            for trace in res.traces:
                task_id = trace.task_id
                t_obj = next(t for t in self.tasks if t.task_id == task_id)
                b_pass = base_passed.get(task_id, False)
                c_pass = trace.grade.passed

                if c_pass and not b_pass:
                    wins += 1
                elif not c_pass and b_pass:
                    regressions += 1
                    if t_obj.held_out:
                        held_out_regressions += 1

            gain = res.pass_rate - baseline_res.pass_rate
            rationale_lines.append(
                f"{cand.candidate_id} ({cand.config.version}): pass_rate={res.pass_rate:.1%}, "
                f"wins={wins}, regressions={regressions}, held_out_regressions={held_out_regressions}"
            )

            # Rejection rule: no regressions allowed on held-out tasks; must show net gain
            if held_out_regressions == 0 and regressions == 0 and gain > best_delta and gain > 0:
                best_delta = gain
                best_candidate = cand.candidate_id

        if best_candidate:
            decision = "RECOMMEND_CANDIDATE"
            rationale = (
                f"Candidate {best_candidate} achieved net gain of +{best_delta:.1%} without held-out regressions. "
                "Adoption remains strictly opt-in and requires explicit owner approval."
            )
        else:
            decision = "REJECT_ALL"
            rationale = "No candidate demonstrated net gain without regressions or exceeded baseline."

        full_rationale = f"{rationale}\n" + "\n".join(rationale_lines)

        return RunSummary(
            run_id=self.ledger.run_id,
            baseline_result=baseline_res,
            candidate_results=candidate_results,
            recommended_candidate_id=best_candidate,
            adoption_decision=decision,
            rationale=full_rationale,
            ledger_sha256=self.ledger.sha256(),
        )

