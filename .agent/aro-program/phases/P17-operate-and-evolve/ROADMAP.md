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
- [ ] CW-6. **Credential-safety proof** (DIFFERENTIATE). Step 1 verify the terminal path: does `terminal` reading `~/.ssh/id_*`,
  `~/.aws/credentials`, `~/.config/gh/hosts.yml` hit an approval gate like the file tools (`agent/file_safety.py`)? Step 2 only if a
  path is ungated: route it through the same gate. Accept: E2E against a temp HOME + `HERMES_HOME` showing each path gated or denied;
  evidence note; one plain sentence for docs only for proven paths. Files likely: `tools/terminal_tool*.py`, `agent/file_safety.py`,
  `tests/tools/`. Size: S verify / S–M fix.
  Status: in draft PR https://github.com/samjuniors/Aro/pull/77 (branch aro/cw-2026-12-11-credential-store-redaction) — awaiting founder review.
- Folded into CW-4: OpenTelemetry export and per-model presets are now commoditised (Antigravity 12-08, Qwen 12-03) — keep, don't headline.
- Not pursued: move-session-to-workspace, Swarm panel, personal-key routing, enterprise MCP allowlists.

### 2026-12-11 Competitor watch — PROPOSED, awaiting founder approval
Source: `evidence/competitor-watch/2026-12-11.md`. Not scope; same draft-PR rule as above.

- CW-6 status: in draft PR https://github.com/samjuniors/Aro/pull/77 (branch aro/cw-2026-12-11-credential-store-redaction) — awaiting
  founder review. Step 1 verified 2026-12-11: credential-store reads are NOT approval-gated, by design (SECURITY.md §3.2), so no read gate;
  the guard is output redaction, which leaked AWS secret key, netrc/pgpass passwords, docker `auth`, kube `client-key-data` in cleartext
  (terminal + `read_file`). PR classifies those stores as secret-bearing + one field pass; ADR 0034 (proposed). Re-ranked up by
  Proton Lumo Code's privacy mode (12-10).
- [ ] CW-7. **Per-agent least-privilege start** (ADD, verify first). Step 1 verify: a newly added gateway room/agent starts with no tools or
  connectors beyond its room grant, and sensitive actions need in-thread approval (Gemini team minis, 12-10, start with no data access).
  Step 2 only if a path over-grants: default it to the grant. Accept: E2E against a temp `HERMES_HOME` with two rooms (A→B→A) showing each
  room's effective toolset; evidence note; results feed CW-1. Files likely: `gateway/platforms/api_server_room_grants.py`,
  `gateway/platforms/access_policy_mixin.py`, toolset resolver in `toolsets.py`, `tests/gateway/`. Size: S verify / M fix.
- Folded into CW-4: OTel cost events and enterprise SSO options (Claude Code 2.1.345) are table stakes — keep, don't headline.
- Not pursued: persona catalogue à la Gemini minis (skills + profiles cover it), team artifact Explore page, VS Code terminal tools.

