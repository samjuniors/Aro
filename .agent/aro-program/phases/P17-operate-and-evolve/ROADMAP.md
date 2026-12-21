# ROADMAP P17: Operate and evolve
Branch: `aro/P17-operate` | Gate: 17.1 | Needs: P16
Goal: Aro keeps improving without chaos: a release train, a triage routine, a safe way to take upstream
security fixes, and a way for new ideas to enter the roadmap.

## Interview batch 1 (Decisions recorded 2026-10-21)
1. Release cadence: **B. every two weeks beta, monthly stable** (ADR 0019, Decision D-22).
2. Triage SLA by severity: **P0 < 12h (hotfix), P1 < 24h, P2 < 48h, P3 within 1 release cycle** (ADR 0020, Decision D-23).
3. Upstream sync routine: **Automated agent pre-screens CVEs & security commits bi-weekly; founder reviews and cherry-picks onto hotfix/release branches** (ADR 0021, Decision D-24).

## Steps
- [x] 0. Recon.
- [x] 1. Operating handbook (`docs/operations.md`): release train, hotfix path, triage board and labels, SLA, deprecation policy, doc review cadence, how to run this program again for a new phase.
- [x] 2. Automation: required checks, release workflow runbook, dependency update policy, stale-doc check (registry `verified` older than 90 days).
- [x] 3. Roadmap intake: Backlog (ADRs) to a new phase `P18+` using this same kit (template in `PROGRAM.md`).
- [x] 🛑 **GATE 17.1** handbook accepted; the program for the next release starts from a fresh `MASTER-ROADMAP.md` block.

## Exit criteria
A new contributor or a fresh agent can ship a patch release from the handbook alone.

## Founder change requests (substeps go in the step above; never renumber)
_none yet_

## NEEDS-BEHAVIOR (asked as options; not implemented without a decision)
_none yet_

## Backlog (proposed ADRs, not scope)

### 2026-12-09 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-09.md`. Not scope; does not change the active phase/step. Per founder request 2026-12-09, the daily watch implements one "proposed" item per run in its own branch `aro/cw-YYYY-MM-DD-<slug>` as a DRAFT PR into AroMain (never merged without founder approval); each item below records its PR once opened. Agents on the roadmap: check these PRs and combine/rebase them with current work.

- [ ] CW-1. **Multiplayer gateway audit + positioning** (DIFFERENTIATE, top pick). Prove one shared Slack (or Teams) room end-to-end:
  two users, in-thread steer (`busy_input_mode=steer`), approval in-thread, per-user attribution via room grants.
  Accept: evidence note with pass/fail per path; gaps logged as NEEDS-BEHAVIOR; a positioning paragraph only for paths that pass.
  Files likely: `gateway/platforms/api_server_room_grants.py`, `gateway/platforms/access_policy_mixin.py`, `plugins/platforms/slack/`,
  `docs/`. Size: M (audit), no core change expected.
- [ ] CW-2. **Session-bound repo events** (ADD). Step 1 verify how `gateway/platforms/webhook.py` routes a GitHub PR comment / CI
  failure today. Step 2 (only if it opens a new session) route events for an Aro-opened PR into the originating session with a desktop badge.
  Accept: E2E against a temp `HERMES_HOME` with a signed sample payload lands in the originating session; unsigned is rejected.
  Files likely: `gateway/platforms/webhook*.py`, session lookup in `hermes_state_*.py`, desktop session badge. Size: S verify / M build.
- [ ] CW-3. **Kanban card = worktree + diff review** (ADD). Reuse `tools/subagent_worktree.py` for Kanban-dispatched tasks; open the
  result in Diff Review (13.S1). Accept: two cards edit the same file in parallel without conflict; each opens its own diff; clean
  worktrees are pruned, dirty ones kept. Files likely: `tools/kanban_tools.py`, `tools/subagent_worktree.py`, desktop review route. Size: M.
- [ ] CW-4. **De-emphasise commoditised slices** (REMOVE/DE-EMPHASISE). Release notes / onboarding stop leading with Cost HUD (13.S2) and
  Browser Preview (13.S4); features unchanged. Accept: copy-only diff reviewed by founder. Size: S.
- [x] CW-5. **Skills format parity check** (DIFFERENTIATE). Confirm Aro `SKILL.md` frontmatter loads in the open SKILL.md format and
  vice versa before claiming compatibility; lead skill messaging with the curator. Size: S.
  Status: merged 2026-12-10 by founder (PR https://github.com/samjuniors/Aro/pull/65, merge 4eb282d1).
  Verified 2026-12-10: names portable 210/210; inbound open-format skill loads; agent-created names could be non-portable → advisory lint.
  Open: nested `metadata.hermes` (204/210) is not string→string per spec — founder decision; curator-led messaging not done.
- Not pursued: swarm mode, realtime voice calls (conflicts with D-11), new-model catalog work (D-25 intake owns it).

### 2026-12-10 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-10.md`. Not scope; same draft-PR rule as above.

- Re-rank: CW-2 becomes the top ADD (Qwen 12-03 PR watch, Codex 0.175). Step 1 verified 2026-12-10: each webhook delivery runs in a
  one-shot session keyed by (profile, route, delivery id) and is closed (`gateway/platforms/webhook.py:76-96,694-740`) — events never reach
  the session that opened the PR. Step 2 now needs a design ADR choosing the PR→session mapping (branch convention vs templated
  `deliver_extra` target) before any build; no role-alternation or cache break allowed. Size: S (ADR) then M.
- [x] CW-6. **Credential-safety proof** (DIFFERENTIATE). Verify the existing read paths and trust model,
  then validate the scoped output-redaction proposal against synthetic credentials in an isolated HOME and
  `HERMES_HOME`. Acceptance: supported direct reads mask the tested fields, ordinary content stays readable,
  and docs state the tested scope without treating masking as isolation. Follow-up: [draft PR #77](https://github.com/samjuniors/Aro/pull/77).
  Status: merged 2026-12-11 (PR #77, merged 16:24 UTC; recorded by the 2026-12-12 watch).
- Folded into CW-4: OpenTelemetry export and per-model presets are now commoditised (Antigravity 12-08, Qwen 12-03) — keep, don't headline.
- Not pursued: move-session-to-workspace, Swarm panel, personal-key routing, enterprise MCP allowlists.

### 2026-12-11 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-11.md`. Not scope; same draft-PR rule as above.

- CW-6 remains proposed in draft [PR #77](https://github.com/samjuniors/Aro/pull/77), with no change
  to read approvals or OS-level isolation. The Lumo Code announcement (12-10) gives this verification higher priority.
- [ ] CW-7. **Per-agent least-privilege start** (ADD, verify first). Step 1 verify: a newly added gateway room/agent starts with no tools or
  connectors beyond its room grant, and sensitive actions need in-thread approval (Gemini team minis, 12-10, start with no data access).
  Step 2 only if a path over-grants: default it to the grant. Accept: E2E against a temp `HERMES_HOME` with two rooms (A→B→A) showing each
  room's effective toolset; evidence note; results feed CW-1. Files likely: `gateway/platforms/api_server_room_grants.py`,
  `gateway/platforms/access_policy_mixin.py`, toolset resolver in `toolsets.py`, `tests/gateway/`. Size: S verify / M fix.
- Folded into CW-4: OTel cost events and enterprise SSO options (Claude Code 2.1.345) are table stakes — keep, don't headline.
- Not pursued: persona catalogue à la Gemini minis (skills + profiles cover it), team artifact Explore page, VS Code terminal tools.

### 2026-12-12 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-12.md`. Not scope; same draft-PR rule as above.

- [x] CW-8. **MCP endpoint credential display** (DIFFERENTIATE, top pick; extends CW-6). Verified 2026-12-12: `aro mcp test` printed an MCP
  URL's `?api_key=` / `user:pass@` in full and `aro mcp list` partially (headers were already masked). Mask the transport line by reusing
  `agent.redact.redact_cdp_url`. Accept: credential absent from both outputs, host/path/public params kept, config.yaml unchanged; 2 tests red on
  base. Follow-up (not in this item): dashboard `GET /api/mcp` still returns the raw URL because the editor round-trips it — needs a write-only
  field design. Files: `aro_cli/mcp_config.py`, `tests/aro_cli/test_mcp_probe_redaction.py`. Size: S.
  Status: merged 2026-12-12 (PR https://github.com/samjuniors/Aro/pull/99, merged 07:38 UTC; recorded by the 2026-12-13 watch).
- [ ] CW-9. **Steer-through-compression proof** (ADD, verify first). Step 1: E2E against a temp `HERMES_HOME` — send a steer message
  (`busy_input_mode=steer`) while context compression runs; assert it reaches the next model request exactly once with strict role alternation
  and no cache break beyond the compression itself. Step 2 only if lost or duplicated: fix at the queue/compression boundary (Codex 0.177 fixed
  the same class 12-11). Files likely: `agent/context_compressor.py`, `agent/turn_context.py`, `agent/turn_api_call.py`, `tests/agent/`.
  Size: S verify / M fix.
  Step 1 verified 2026-12-19: no bug. `steer()` only writes `_pending_steer` under its lock and compression never touches it;
  a steer queued during `_compress_context` is delivered once after the next tool batch, and a delivered steer summarized away
  returns once as the live anchor (`_ensure_compressed_has_user_turn`). Step 2 not needed. Two E2E proof tests added with
  mutation checks (`tests/agent/test_steer_during_compression.py`).
  Status: in draft PR https://github.com/samjuniors/Aro/pull/150 (branch aro/cw-2026-12-19-steer-through-compression) — awaiting founder review.
- [ ] CW-10. **Loaded-instructions transparency** (DIFFERENTIATE, verify first). Step 1: check whether the desktop context breakdown already
  lists loaded AGENTS.md / context files and lazily added subdirectory hints. Step 2 only if not: expose which files loaded, when (session start
  vs mid-session hint) and whether truncated, read-only, without rebuilding the system prompt. Files likely: `agent/context_file_sources.py`,
  `agent/subdirectory_hints.py`, desktop context breakdown. Size: S verify / M build (may touch an RPC payload — check before picking).
  Step 1 verified 2026-12-14: the backend already sends the per-file manifest in `session.context_breakdown.context_files`
  (`agent/context_file_sources.py`, `tui_gateway/methods_session.py`); the desktop type has it but nothing rendered it. Step 2 is
  renderer-only (no RPC change). Not covered: mid-session subdirectory hints (not in the manifest) — follow-up if wanted.
  Status: merged 2026-12-14 (PR https://github.com/samjuniors/Aro/pull/110, merge 435a8ad0; recorded by the 2026-12-15 watch).
- Folded into CW-4: OTel span enrichment / OTel export gateways (Claude Code 2.1.346, Codex 0.177) — keep, don't headline.
- Folded into CW-1: multiplayer agent rooms now ship in Cursor (12-07), Perplexity Teammates (12-09) and Grok Build 2.0.5 — position only on
  what CW-1 proves (self-hosted, profile-isolated rooms, room grants), not on "multiplayer".
- Not pursued: vim bindings, macOS sandbox `allowNewRepositories`, 5-level nested subagents, MiniMax M4 (D-25 intake), single-owner sign-off.

### 2026-12-13 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-13.md`. Not scope; same draft-PR rule as above.

- Re-rank: CW-2 is the top ADD again — Qwen Code (12-10) shows live PR status on a PR-bound session. Its next step (design ADR) is
  CW-2a below; the build stays blocked on the founder choosing that ADR.
- [ ] CW-2a. **PR → session binding ADR** (part of CW-2). Proposed ADR choosing the mapping: explicit opt-in binding
  `(profile, repo, PR) → session_id` (CLI + skill, defaulting to the running session), a webhook route target that mirrors labelled,
  untrusted event text into that session via `gateway/mirror.py::mirror_to_session(session_id=…, role="user")`, unbound events keep
  today's one-shot run. Accept: ADR in `docs/adr/` with alternatives, invariants (alternation, cache, profile scope, signature), test plan.
  Size: S (doc only).
  Status: superseded — PR #109 closed 2026-12-14; the ADR (accepted, with "As built") and phase 1 landed via PR #113 (merge d22b04ec).
- [ ] CW-11. **Resume with an unavailable model** (ADD, verify first; Antigravity 2.40 fixed the same class 12-11). Step 1: E2E against a
  temp `HERMES_HOME` — resume a session whose stored model/provider is no longer configured; record whether it hard-fails, silently
  swaps, or tells the user. Step 2 only if it fails or swaps silently: fall back to the profile default and say so in one visible notice,
  without rewriting past turns or the system prompt mid-conversation. Files likely: session resume paths in `tui_gateway/`, `cli.py`
  mixins, `agent/agent_init.py`. Size: S verify / M fix.
  Step 1 verified 2026-12-16 (temp `HERMES_HOME`): signed-out saved provider hard-fails with `AuthError`; a removed, unhealable provider
  silently sent the saved model to the profile's provider. Step 2 built in `tui_gateway/server.py` only (profile default + existing one-shot
  notice; ADR 0036 proposed). CLI `--resume` not changed.
  Status: merged 2026-12-18 into `testing` — PR https://github.com/samjuniors/Aro/pull/132, merge ff27b9d1. In `AroMain` via #156 (396b8b6f) 2026-12-19.
- Folded into CW-4: multi-channel scheduled delivery (Aro `cron/scheduler_delivery.py`), fail-closed hooks (`agent/shell_hooks.py`),
  plugin-update permission diff (`aro_cli/plugins_cmd_catalog.py`) and standing approvals (`tools/approval.py`) now ship in Qwen 12-10,
  Antigravity 2.40 and Claude Duet GA — Aro has all four; keep, don't headline.
- Not pursued: JS REPL core tool (terminal covers it), per-workspace extension versions, enterprise admin policies, jump-to-first-prompt.

### 2026-12-14 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-14.md`. Not scope; same draft-PR rule as above.

- [ ] CW-12. **Goal spend cap** (ADD, verify first; answers GPT-6.3 Astra Persistent mode, 12-11). Step 1: E2E against a temp
  `HERMES_HOME` — check that per-session token totals stay correct across compression and resume (no reset, no double count).
  Step 2 only if they do: `/goal` takes an optional token cap (cost cap only where the model is priced), shows spend so far in
  `/goal status`, and auto-pauses between turns when the cap is crossed, like the turn budget. Config in `config.yaml` `goals`,
  no env var; no system-prompt change. Accept: a goal with a small cap pauses after the turn that crosses it, status shows spend,
  resume needs an explicit `/goal resume`. Files likely: `aro_cli/goals.py`, `aro_cli/goal_command.py`, `gateway/run_goals.py`,
  `aro_cli/config_defaults.py`, `tests/aro_cli/`. Size: S verify / M build.
  Step 1 verified 2026-12-17 (code trace + real SessionDB test): agent in-memory counters reset when the agent is rebuilt (resume,
  gateway eviction); SessionDB keeps per-session delta rows (no absolute writer left) and compression rotates the session id. Built
  on the DB rows: baseline at set/resume, parent banked in `migrate_goal_to_session`, `/goal cap <tokens|off>`, `goals.max_tokens`
  (default off), pause after the crossing turn, spend in `/goal status`; ADR 0037 proposed. Not built: USD cap, 70/85% warnings.
  Status: merged 2026-12-18 into `testing` (PR https://github.com/samjuniors/Aro/pull/145, merge 488ffca2). In `AroMain` via #156 (396b8b6f) 2026-12-19.
- CW-10 picked today (verify done, renderer-only build) — see its entry above.
- Folded into CW-4: programmatic tool calling is table stakes now (GitHub Copilot 12-10); Aro's `execute_code` has it — keep, don't
  headline; docs should describe its trust model (whole-script approval, not a capability sandbox).
- Not pursued: a restricted JS runtime for PTC (duplicates `execute_code`), persistent-reasoning model switch (D-25 intake owns models).

### 2026-12-15 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-15.md`. Not scope; same draft-PR rule as above.

- [ ] CW-13. **Catastrophic-delete floor: close spelling gaps** (ADD, top pick; Claude Code 2.1.347 refuses `rm` of home/disk/system
  roots, 12-14). Verified 2026-12-15 by probe: `/bin/rm -rf /`, `command rm -rf /`, `nice rm -rf ~`, `timeout 5 rm -rf ~`,
  `rm -rf /usr/`, `rm -rf /Users` are only "dangerous", so yolo / `approvals.mode=off` / cron approve mode run them. Extend the existing
  `HARDLINE_PATTERNS` (no new tool/config): rm by absolute path, `command`/`nice`/`timeout` wrappers, trailing slash on protected
  roots, macOS `/Users` and `/System`. `find … -delete` stays an approval prompt (blocking it would break `find ~ -name '*.pyc' -delete`).
  Accept: every listed spelling hardline-blocked; the existing `_HARDLINE_ALLOW` list still passes; new cases red on base.
  Files: `tools/approval_detection.py`, `tests/tools/test_hardline_blocklist.py`. Size: S.
  Status: merged 2026-12-15 via PR #129 (merge 459173a8), which superseded draft #121 and fixed an exponential regex backtrack in the
  `timeout` wrapper pattern (`timeout -s -s …`). Lesson for future floor edits: fuzz new wrapper alternations for catastrophic backtracking.
- Folded into CW-4: OTel export retry, runner healthz/secret rotation (Claude Code 2.1.347) — keep, don't headline.
- Not pursued: auto-mode "allow what I blocked" prompt (approval prompt already offers once/session/always), plan-mode clarifying
  questions (Plan approval mode just landed in #118), user-facing agent eval (`/eval-builder`, Gemini environment-based eval) — revisit
  after CW-12/CW-9. New lead: MCP "tasks" (long-running calls) support in Aro's MCP client — unchecked.
- Addendum 2026-12-15 (China-lab sweep: DeepSeek, Kimi, Z.ai ZCode, Qwen, MiniMax): no new item — Aro already has computer use,
  on-demand tool loading, invalid-argument recovery and per-child delegation models. **Re-rank: CW-11 is the next pick after CW-13**;
  Kimi Code 2.7.3 (11-24) fixed the same "session won't open after its model became unavailable" class as Antigravity 2.40.

### 2026-12-16 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-16.md`. Not scope; same draft-PR rule as above.

- CW-11 picked today (verify done, built) — see its entry above; draft PR #132.
- [ ] CW-14. **Billing-class guard on model fallback** (ADD, verify first; Claude Code 2.1.348 stops before continuing a chat on another
  account, 12-15). Step 1: from data Aro already has (credential source: OAuth/pool vs API key vs local endpoint), check whether resume
  (CW-11) or the fallback chain can move a chat from subscription/local to a metered key, and whether the user learns before the turn.
  Step 2 only if it can: show the switch before the turn in attended sessions; in unattended runs (cron, gateway rooms) stop with a clear
  error unless `config.yaml` allows it. No env var, no system-prompt change. Accept: E2E against a temp `HERMES_HOME` for both outcomes.
  Files likely: `tui_gateway/server.py` (`_resolve_agent_model_runtime`), `aro_cli/fallback_config.py`, `aro_cli/runtime_provider.py`,
  `cron/`, `tests/tui_gateway/`. Size: S verify / M build.
  Step 1 verified 2026-12-18: the model fallback chain is opt-in and already posts a notice; the gap is the credential pool — an
  OAuth (subscription) entry and an API-key entry for one provider rotated a limited session onto the key with only a log line, and new
  sessions selected the key while the subscription was benched. Built: "Billing switch" notice on OAuth→key rotation +
  `credential_pool_allow_metered_rotation` (config.yaml, default true; false keeps such pools off the key). ADR 0038 proposed.
  Not built: block-by-default for unattended runs, same flag for the model fallback chain, attended ask-before-switch.
  Status: merged 2026-12-18 into `testing` (PR https://github.com/samjuniors/Aro/pull/148, merge 70693c83). In `AroMain` via #156 (396b8b6f) 2026-12-19.
- Re-rank: **CW-12 (goal spend cap) is the next pick** — ZCode 4.2.1 (12-15) pauses workflows at usage limits with an auto-continue toggle.
- Folded into CW-4: MCP client / compaction tracing (Claude Platform 12-15..16), partner-plugin counts and browser URL allowlists
  (Antigravity 2.41.1) — keep, don't headline.
- Not pursued: Decisions API / auto reasoning escalation (D-25 intake owns models), CodeMender dashboards, Skydive parity (Aro has computer
  use), git-dir restriction (SECURITY.md §3.2), MiniMax MFlashKV / Finance Last Exam (infra/benchmark).

### 2026-12-17 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-17.md`. Not scope; same draft-PR rule as above.

- CW-12 picked today (verify done, built) — see its entry above; draft PR #145. Codex CLI 0.178 (12-15) warns at 70%/85% of a
  monthly spend limit: a follow-up on CW-12's numbers if the founder wants it, not a new item.
- [ ] CW-15. **MCP server events into the running session** — step 1 verified 2026-12-20 (no subscription handling; spec moved to
  `subscriptions/listen` + SEP-3415 events extension; catalog support Unknown) → capability probe in draft PR
  https://github.com/samjuniors/Aro/pull/163 (branch aro/cw-2026-12-20-mcp-server-events-probe) — awaiting founder review. Step 2
  stays parked until `aro mcp test` shows a server the founder uses advertising events. (ADD, verify first; Claude Code 2.1.349 subscribes to MCP server events,
  12-16). Step 1: list which MCP servers in Aro's catalog advertise `resources.subscribe`; confirm Aro's MCP client has no
  subscription handling (grep found none under `tools/` 12-17); check whether the ADR 0035 mirror path (`gateway/mirror.py`) can
  carry a non-webhook event source unchanged. Step 2 only if a catalog server emits events users want: subscribe per session (opt-in),
  deliver updates between turns as labelled untrusted text through that path — never a mid-loop user message, no cache break, no new
  core tool, profile-scoped. Accept: E2E against a temp `HERMES_HOME` with a stub MCP server emitting `notifications/resources/updated`.
  Files likely: `tools/mcp_tool_*.py`, `gateway/mirror.py`, `tests/tools/`. Size: S verify / M build.
- Re-rank: **CW-14 (billing-class guard, S verify) is the next pick**, then CW-9, then CW-15.
- Folded into CW-4: OTel export GA (Claude Platform 12-16), subagent concurrency limits, voice coding (Claude Code beta, press 12-16),
  free computer use (Gemini, press 12-15) — keep, don't headline.
- DIFFERENTIATE (no build): Aro already strips host credentials from stdio MCP children (`tools/mcp_tool_config.py::_build_safe_env`;
  Grok Build 3.34 fixed this 12-10) and refuses same-name skill shadowing (`tools/skills_tool.py`; Claude Code 2.1.349 12-16).
- Not pursued: queued `/compress` during a reply (Kimi 2.10.1; me-too), auto-applied MCP config (conflicts with the cache invariant),
  Sign in with Claude, Rust SDK, usage-by-tag analytics, NVIDIA Nemotron 3.5 Decision (D-25 intake owns models).

### 2026-12-18 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-18.md`. Not scope; same draft-PR rule as above.

- CW-14 picked today (verify done, built) — see its entry above; draft PR #148.
- [ ] CW-16. **MCP argument-scoped deny/ask rules** — step 1 verified 2026-12-21 (MCP calls gated only per server/tool;
  `approvals.deny` matched terminal commands only) → deny rules `mcp__<server>__<tool>(<arg>:<glob>)` in draft PR
  https://github.com/samjuniors/Aro/pull/165 (branch aro/cw-2026-12-21-mcp-argument-rules) — awaiting founder review. Ask rules
  and dry-run mode not built (follow-up if wanted). (ADD, verify first; Claude Code 2.1.352 adds rules on one MCP tool parameter,
  12-17). Step 1: check whether the existing user deny rules / permanent allowlist (`tools/approval_floors.py`) and their config shape
  can take an MCP form (`mcp_<server>_<tool>(arg:glob)`) without a new rule language; list which catalog MCP write tools users would
  scope (repo, path, channel). Step 2 only if reusable: deny and always-ask rules first (fail-closed, never a broadening allow),
  matched on the call's top-level arguments before the RPC fires; no new core tool, no env var, profile-scoped config.
  Accept: E2E against a temp `HERMES_HOME` with a stub MCP server — a denied argument is blocked before transport, a non-matching
  call follows today's trust/readOnlyHint path. Files likely: `tools/approval_floors.py`, `tools/mcp_tool_handlers.py`,
  `aro_cli/config_defaults.py`, `tests/tools/`. Size: S verify / M build.
- Re-rank: **CW-9 (steer-through-compression, S verify) is the next pick**, then CW-15, then CW-16.
- DIFFERENTIATE (no build): Aro's hardline delete floor already runs before allow rules, yolo and `approvals.mode=off` (CW-13);
  Claude Code 2.1.352 made the same change for auto mode 12-17.
- Folded into CW-4: partner-plugin counts and sectioned settings (Antigravity 2.42.0), OTel tool-name enrichment (Claude Code 2.1.352).
- Not pursued: `/code-review --stack` (niche stacked-branch workflow), `pluginRedirects` managed setting, Enterprise Frontier
  Safeguards, Model Hardware Standard (physical devices; outside Aro's scope).

### 2026-12-19 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-19.md`. Not scope; same draft-PR rule as above.

- CW-9 picked today (verify done, no bug; proof tests only) — see its entry above; draft PR #150.
- [ ] CW-17. **MCP-served skills, safety first** (ADD, verify first; Claude Code 2.1.353 made MCP-served skills GA, 12-18).
  Step 1: confirm the MCP skills mechanism is a stable published spec (not experimental) and list which catalog MCP servers ship
  skills; confirm Aro's MCP client has none (grep `skill` in `tools/mcp_tool*.py` found nothing 12-19). Step 2 only if both hold:
  load MCP skills through the existing skills loader with the Skills Guard scan, a source/trust label, next-session activation
  (cache rule; `--now` opt-in like `/skills install --now`) and no automatic shell execution; no new core tool, no env var,
  profile-scoped. Accept: E2E against a temp `HERMES_HOME` with a stub MCP server serving one skill — it appears labelled in the
  skills list only after the next session starts, and a skill the guard flags is refused. Files likely: `tools/mcp_tool_handlers.py`,
  `tools/skills_tool.py`, `agent/skill_*`, `tests/tools/`. Size: S verify / M build.
- CW-16 addition: optional dry-run (log-only) mode for a deny rule before it enforces (Google Agent Platform 12-16).
- CW-15 addition: also check whether an MCP server that failed at startup gets its tools back on a later turn without restart
  (Codex 0.179 12-17); Aro already reconnects with backoff after a crash (`tools/mcp_tool.py`), Grok 3.35 just added that.
- Re-rank: **CW-15 (MCP server events, S verify) is the next pick**, then CW-16, then CW-17.
- Folded into CW-4 (keep, don't headline): MCP image results, MCP auto-restart with backoff — now table stakes. Positioning line:
  a checked-out repo cannot loosen the user's approvals (config lives in the profile home).
- Not pursued: Gemini Helium (D-25 intake owns models), Gemini Mac connectors / free computer use (consumer desktop), Bitbucket PR
  following (record under CW-2), Grok Android app, sandbox-escape retry approval (Aro has no such retry path found), TLS key change,
  org-plugin content-scan rollout.

### 2026-12-20 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-20.md`. Not scope; same draft-PR rule as above.

- CW-15 picked today (step 1 verified; step 2 parked) — see its entry above; draft PR #163.
- [ ] CW-18. **"Waiting on you" marker for background sessions** (ADD, verify first; Qwen Code 12-17 surfaces sessions that need
  input). Step 1: check whether the desktop session list marks a non-active session that is blocked on an approval or clarify
  prompt, and which gateway state says so (`tui_gateway/server.py` pending-approval paths, `SessionDB.session_unread`). Step 2 only
  if missing: derive the marker from that real state (no local `useState` copy, per the UI mapping rules), clear it when the prompt
  is answered or expires, no new RPC unless the state is not already exposed (then ADR). Accept: desktop test that a session with a
  pending approval shows the marker and loses it after the answer; screenshot vs prototype. Files likely:
  `apps/desktop/src/components/assistant-ui/thread/list.tsx`, `apps/desktop/src/types/hermes.ts`, `tui_gateway/server.py`.
  Size: S verify / S–M build.
- CW-16 addition: Google Agent Platform shipped CEL argument policies 12-18 — second vendor after Claude Code 12-17. Keep Aro's
  existing rule shape (no expression language); deny/ask only, top-level string args, fail-closed on a missing/non-string arg.
- CW-2 note: Qwen Code 12-17 tries fixes on PRs and tracks checks across PRs (record only).
- Re-rank: **CW-16 (MCP argument rules, S verify) is the next pick**, then CW-18, then CW-17.
- Not pursued: Skydive on Windows, Grok CarPlay, Claude spoken requests / Quick Write (consumer voice/desktop surfaces), Gemini
  Helium GA (D-25 intake owns models), GLM-5.4 on Bedrock, Antigravity 2.41.3 (maintenance).

### 2026-12-21 Competitor watch — no new updates
Source: `evidence/competitor-watch/LEDGER.md` run log (no report: nothing new since 12-20). Not scope.

- CW-16 picked today (verify done, deny rules built) — see its entry above; draft PR #165.
- Re-rank: **CW-18 ("waiting on you" marker, S verify) is the next pick**, then CW-17.
