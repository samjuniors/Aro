"""OLYQA Harness Lab: isolated, safe evaluation harness inspired by Harness2.

Enforces:
- Immutable task baselines and non-sensitive evaluation workloads
- Strict sandbox, credential isolation, and permission denial
- Bounded time, token, and USD budgets (k <= 2 candidate limit)
- Propose-Probe-Compose offline evaluation loop
- Zero autonomous self-modification or production config writes
"""
from __future__ import annotations

from evals.harness_lab.policies import (
    BaselinePolicy,
    CandidatePolicy,
    PolicyConfig,
)
from evals.harness_lab.runner import (
    EvaluationResult,
    ExecutionLedger,
    HarnessLabRunner,
    RunSummary,
)
from evals.harness_lab.sandbox import (
    BudgetExceededError,
    FailureClassification,
    HarnessSandbox,
    PermissionDeniedError,
)
from evals.harness_lab.tasks import (
    FROZEN_TASKS,
    HarnessTask,
    TaskGrade,
)

__all__ = [
    "BaselinePolicy",
    "BudgetExceededError",
    "CandidatePolicy",
    "EvaluationResult",
    "ExecutionLedger",
    "FROZEN_TASKS",
    "FailureClassification",
    "HarnessLabRunner",
    "HarnessSandbox",
    "HarnessTask",
    "PermissionDeniedError",
    "PolicyConfig",
    "RunSummary",
    "TaskGrade",
]

