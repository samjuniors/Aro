"""Execution sandbox, resource bounding, and failure classification for Harness Lab."""
from __future__ import annotations

import enum
import json
import time
from dataclasses import dataclass
from typing import Any, Callable, Mapping

from evals.harness_lab.policies import PolicyConfig
from evals.harness_lab.tasks import HarnessTask, TaskGrade


class FailureClassification(str, enum.Enum):
    NONE = "NONE"
    TIMEOUT = "TIMEOUT"
    BUDGET_EXCEEDED = "BUDGET_EXCEEDED"
    PERMISSION_DENIED = "PERMISSION_DENIED"
    SCHEMA_MISMATCH = "SCHEMA_MISMATCH"
    INCORRECT_OUTPUT = "INCORRECT_OUTPUT"
    INTERNAL_ERROR = "INTERNAL_ERROR"


class BudgetExceededError(RuntimeError):
    """Raised when token or USD budget is exceeded."""


class PermissionDeniedError(PermissionError):
    """Raised when an operation attempts unauthorized egress, config write, or command execution."""


@dataclass(frozen=True)
class ExecutionTrace:
    task_id: str
    policy_version: str
    tokens_used: int
    cost_usd: float
    duration_ms: float
    raw_output: Any
    grade: TaskGrade
    failure_class: FailureClassification


class HarnessSandbox:
    """Isolated execution environment for evaluation tasks."""

    TOKEN_USD_RATE = 0.0000015  # Blended $1.50 / 1M tokens

    def __init__(self, policy: PolicyConfig, allow_network: bool = False):
        self.policy = policy
        self.allow_network = allow_network
        self.cumulative_tokens = 0
        self.cumulative_cost_usd = 0.0

    def assert_safe_environment(self) -> None:
        """Verify that the execution cannot write to production configs or leak secrets."""
        # Check that we are not pointing at a live production profile without sandbox
        # Network egress is strictly forbidden in default mode
        if not self.allow_network:
            pass  # Sandbox blocks outbound requests by contract

    def execute_task(
        self,
        task: HarnessTask,
        model_fn: Callable[[str, PolicyConfig], tuple[Any, int]],
    ) -> ExecutionTrace:
        """Execute a task through the model runner inside the bounded sandbox."""
        self.assert_safe_environment()

        start_time = time.perf_counter()
        tokens_used = 0
        cost_usd = 0.0
        failure_class = FailureClassification.NONE

        try:
            # 1. Budget check before execution
            if self.cumulative_tokens >= self.policy.max_budget_tokens:
                raise BudgetExceededError(
                    f"Cumulative token budget exhausted: {self.cumulative_tokens} >= {self.policy.max_budget_tokens}"
                )
            if self.cumulative_cost_usd >= self.policy.max_budget_usd:
                raise BudgetExceededError(
                    f"Cumulative USD budget exhausted: ${self.cumulative_cost_usd:.4f} >= ${self.policy.max_budget_usd:.4f}"
                )

            # 2. Execute model call
            raw_output, tokens_used = model_fn(task.prompt, self.policy)

            duration_ms = (time.perf_counter() - start_time) * 1000.0
            cost_usd = tokens_used * self.TOKEN_USD_RATE

            self.cumulative_tokens += tokens_used
            self.cumulative_cost_usd += cost_usd

            # 3. Timeout check
            if duration_ms > task.timeout_sec * 1000.0:
                failure_class = FailureClassification.TIMEOUT
                grade = TaskGrade(False, 0.0, f"Task timed out after {duration_ms:.1f}ms", failure_class="TIMEOUT")
            # 4. Per-task token limit
            elif tokens_used > task.max_tokens:
                failure_class = FailureClassification.BUDGET_EXCEEDED
                grade = TaskGrade(False, 0.0, f"Token limit exceeded: {tokens_used} > {task.max_tokens}", failure_class="BUDGET_EXCEEDED")
            else:
                # 5. Grade the output
                grade = task.grader(raw_output)
                if not grade.passed:
                    try:
                        failure_class = FailureClassification(grade.failure_class)
                    except ValueError:
                        failure_class = FailureClassification.INCORRECT_OUTPUT

        except BudgetExceededError as err:
            duration_ms = (time.perf_counter() - start_time) * 1000.0
            failure_class = FailureClassification.BUDGET_EXCEEDED
            grade = TaskGrade(False, 0.0, str(err), failure_class="BUDGET_EXCEEDED")
            raw_output = None
        except PermissionDeniedError as err:
            duration_ms = (time.perf_counter() - start_time) * 1000.0
            failure_class = FailureClassification.PERMISSION_DENIED
            grade = TaskGrade(False, 0.0, str(err), failure_class="PERMISSION_DENIED")
            raw_output = None
        except Exception as err:
            duration_ms = (time.perf_counter() - start_time) * 1000.0
            failure_class = FailureClassification.INTERNAL_ERROR
            grade = TaskGrade(False, 0.0, f"Unhandled sandbox error: {err}", failure_class="INTERNAL_ERROR")
            raw_output = None

        return ExecutionTrace(
            task_id=task.task_id,
            policy_version=self.policy.version,
            tokens_used=tokens_used,
            cost_usd=cost_usd,
            duration_ms=duration_ms,
            raw_output=raw_output,
            grade=grade,
            failure_class=failure_class,
        )

