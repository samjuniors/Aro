# ADR 0037: Token cap for /goal
Status: proposed
Date / Author: 2026-12-17 / scheduled competitor watch (CW-12), awaiting founder review
Context: `/goal` runs unattended until the judge says done or the turn budget (`goals.max_turns`) runs out.
One turn can cost a few thousand tokens or a few million, so turns are a weak spend bound. Codex CLI 0.178
(2026-12-15) warns at 70% / 85% of a monthly limit, ZCode 4.2.1 (2026-12-15) pauses workflows at usage
limits, and GPT-6.3 Astra Persistent mode (2026-12-11) runs long goals. Aro had no spend bound on a goal.
Decision: a goal carries an optional token cap (`goals.max_tokens`, default 0 = none; `/goal cap <tokens|off>`
on the current goal). Spend is read from the SessionDB per-session token counters (the same sum `/status`
shows), after flushing the background token writer. `migrate_goal_to_session` banks the parent's spend
at compression, so the child counts from zero without double counting; `/resume` keeps counting because
the DB row persists. The goal pauses between turns when spend reaches the cap, exactly like the turn budget;
`/goal resume` starts a fresh allowance. No system-prompt change, no env var, no new tool.
Alternatives considered: (1) read `agent.session_total_tokens` at each surface — resets when the agent is
rebuilt (resume, gateway eviction) and needs three call-site changes; (2) a cost cap in USD — only priced
models have it; left as a follow-up on the same columns (`estimated_cost_usd`); (3) stop mid-turn — breaks
the "turn finishes, then pause" contract the turn budget already set.
Impact: `aro_cli/goals.py` (state fields, spend read, pause), `aro_cli/goal_command.py` (`/goal cap`),
`config_defaults.py`, docs. Old goal rows load with no cap. Known limit: the pause lands after the
crossing turn; a token row that ever goes down restarts the count from zero for that read.
Roadmap slot: P17 Backlog CW-12 (competitor watch 2026-12-14, re-ranked 2026-12-16).
Acceptance: `tests/aro_cli/test_goal_token_cap.py` (red on base); existing goal suites green.
