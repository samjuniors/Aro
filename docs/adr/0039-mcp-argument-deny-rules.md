# ADR 0039: MCP argument deny rules in `approvals.deny`
Status: proposed
Date / Author: 2026-12-21 / scheduled competitor watch (CW-16), awaiting founder review

Context: Claude Code 2.1.352 (2026-12-17) added permission rules scoped to one MCP tool parameter, and Google's
Agent Platform shipped CEL policies over MCP tool arguments (2026-12-18). Step 1 of CW-16 checked Aro: MCP calls are
gated only per server (`trust: untrusted` + `readOnlyHint`, `tools/mcp_tool_handlers.py::_trust_gate_check`) and per
tool (include/exclude lists). `approvals.deny` globs (`tools/approval_floors.py::_match_user_deny_rule`) match
terminal commands only. A user who trusts the GitHub server but never wants the agent to touch `acme/prod-*` has no
way to say so short of writing a plugin hook.

Decision: `approvals.deny` entries of the form `mcp__<server>__<tool>(<argument>:<glob>)` block an MCP call before
any transport work (before the trust prompt, the circuit breaker and lazy spawn), under yolo and `mode: off` too.
The tool part and value are case-insensitive fnmatch globs against the registered tool name and the call's
top-level argument. A matching tool whose call omits the argument or passes a non-string is blocked (fail-closed:
the server may default it). Deny only — no argument-scoped allow, no expression language, no new config key, no
env var. Config is read at call time through the profile-aware approval config, so each profile keeps its own rules.

Alternatives considered: a CEL/expression language (Google) — more power than the use case needs and a new parser
on a security path; a per-server `deny_args` key in the MCP server block — a second place to look for deny rules;
an "always ask" variant — useful but needs a new key; left as a follow-up if the founder wants it.

Impact: one function in `tools/approval_floors.py`, a 5-line check in the MCP tool handler, docs in
`website/docs/user-guide/security.md`. No schema change, no cache impact, no UI.
Roadmap slot: P17 Backlog CW-16.
Acceptance: `tests/tools/test_mcp_trust_gating.py::TestArgumentDenyRules` — a denied, missing or non-string argument
never reaches the server even on a trusted server; a non-matching call and another server follow today's trust path.
