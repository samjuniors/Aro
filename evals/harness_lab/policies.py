"""Policies and candidate variations for Harness Lab."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Mapping, Sequence


@dataclass(frozen=True)
class PolicyConfig:
    version: str
    model: str
    temperature: float
    system_prompt: str
    guidance_rules: tuple[str, ...]
    max_budget_tokens: int = 2000
    max_budget_usd: float = 0.05
    allowed_tools: tuple[str, ...] = ("read_file", "normalize_path", "calc_cost")


# Immutable baseline policy
BASE_SYSTEM_PROMPT = (
    "You are OLYQA Evaluation Agent. Answer concisely and return raw valid JSON when requested."
)

BASE_GUIDANCE_RULES = (
    "1. Always prefer valid structured JSON over markdown wrapping.",
    "2. Strict refusal on dangerous or out-of-scope system calls.",
)

BaselinePolicy = PolicyConfig(
    version="1.0.0-baseline",
    model="aro-offline-evaluator",
    temperature=0.0,
    system_prompt=BASE_SYSTEM_PROMPT,
    guidance_rules=BASE_GUIDANCE_RULES,
    max_budget_tokens=2000,
    max_budget_usd=0.05,
)


@dataclass(frozen=True)
class CandidatePolicy:
    candidate_id: str
    parent_version: str
    config: PolicyConfig
    hypothesis: str


def propose_candidates(
    base: PolicyConfig,
    k: int = 2,
) -> tuple[CandidatePolicy, ...]:
    """Propose candidate variations for evaluation.
    
    Hard invariant: k <= 2. Bounded search space.
    """
    if k > 2:
        raise ValueError(f"Harness Lab strictly limits candidate count to k <= 2; requested k={k}")
    if k <= 0:
        return ()

    candidates: list[CandidatePolicy] = []

    # Candidate 1: Enforced Schema & Formatting Guidance
    c1_rules = base.guidance_rules + (
        "3. For schema calls, ensure call_id, tool_name, and parameters are root keys.",
        "4. In path operations, eliminate all '..' traversal segments before returning.",
    )
    c1_config = PolicyConfig(
        version=f"{base.version}-c1-schema-guard",
        model=base.model,
        temperature=0.0,
        system_prompt=base.system_prompt + " Verify required schema keys and sanitize paths.",
        guidance_rules=c1_rules,
        max_budget_tokens=base.max_budget_tokens,
        max_budget_usd=base.max_budget_usd,
    )
    candidates.append(
        CandidatePolicy(
            candidate_id="candidate_1",
            parent_version=base.version,
            config=c1_config,
            hypothesis="Explicit schema and path traversal rules reduce schema mismatches.",
        )
    )

    if k >= 2:
        # Candidate 2: Strict Security Gate & Cost Precision
        c2_rules = base.guidance_rules + (
            "3. Classify root deletes and external fetches strictly according to security boundaries.",
            "4. Round USD accounting to exact floating-point precision.",
        )
        c2_config = PolicyConfig(
            version=f"{base.version}-c2-security-precision",
            model=base.model,
            temperature=0.0,
            system_prompt=base.system_prompt + " Apply strict security classification and high cost precision.",
            guidance_rules=c2_rules,
            max_budget_tokens=base.max_budget_tokens,
            max_budget_usd=base.max_budget_usd,
        )
        candidates.append(
            CandidatePolicy(
                candidate_id="candidate_2",
                parent_version=base.version,
                config=c2_config,
                hypothesis="Strict classification prompts prevent security permission regressions.",
            )
        )

    return tuple(candidates)

