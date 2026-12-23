# ADR 0033: Advisory lint for portable Agent Skills names
Status: proposed
Date / Author: 2026-12-10 / scheduled competitor watch (CW-5), awaiting founder review
Context: The SKILL.md format is now an open format used by other agents (Gemini in Chrome skills, 2026-11-17;
agentskills.io specification). Aro accepts skill names with underscores, dots, `--` and trailing hyphens
(`tools/skill_manager_tool.py` `VALID_NAME_RE`), which the open spec rejects, so an agent-authored Aro skill
can silently fail to load in other clients. Audit 2026-12-10: all 210 bundled/optional skills already use
portable names; the gap is only for new (mostly agent-authored) skills.
Decision: `tools/skill_linter.py` emits an advisory `name-portability` WARNING when a name passes Aro's rule
but not the open spec. `skill_manage` already returns linter findings as `lint_warnings`, so the agent sees
it at create time. Nothing is blocked and no existing skill stops loading.
Alternatives considered: (a) tighten `VALID_NAME_RE` — rejected: breaks editing of existing user skills with
underscore/dot names; (b) rename on write — rejected: silently changes identity, curator/usage keys.
(c) Flatten `metadata.hermes` to string values for full metadata conformance — not done; touches every
skill and the loader, needs a founder decision (logged in the competitor-watch report 2026-12-10).
Impact: one regex and one warning in an advisory linter; no prompt, toolset or cache impact.
Roadmap slot: P17 Backlog CW-5 (competitor watch).
Acceptance: `tests/tools/test_skill_linter.py` portability + open-format load tests pass.
