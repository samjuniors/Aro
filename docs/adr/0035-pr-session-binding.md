# ADR 0035: GitHub PR events reach the session that opened the PR through an explicit binding
Status: accepted, phase 1 built (2026-12-14, founder asked to implement it; see "As built" below)
Date / Author: 2026-12-13 / scheduled competitor watch (CW-2a, step 2 of CW-2)
Context: CW-2 asks that review comments and failed checks on a PR Aro opened land in the session that
opened it. Qwen Code shows live PR state on a PR-bound session (weekly 2026-12-10) and lets GitHub events
advance the conversation (2026-11-05); Codex 0.175 watches PRs. Verified on AroMain e3732cd0:
- every webhook delivery runs in its own one-shot session keyed by (profile, route, delivery id) and is
  closed when the run ends (`gateway/platforms/webhook.py::_WebhookDeliveryIdentity`, `_spawn_agent_run`,
  `_end_webhook_session`), so the originating session never sees the event;
- Aro already has an alternation-safe way to write into another session's transcript:
  `gateway/mirror.py::mirror_to_session(..., session_id=..., role="user")` (cron briefs; webhook routes with
  `mirror_to_session: true` via `webhook.py::_mirror_delivery`). It targets a static chat from `deliver_extra`,
  so it cannot follow "the session that opened PR #n", and desktop/TUI sessions have no chat id to target;
- each terminal command gets the running session's id in `HERMES_SESSION_ID` per command
  (`tools/environments/base_session_env.py`), so a CLI run by the agent knows which session it is in;
- TUI/desktop `prompt.submit` replays durable history from SQLite (`tui_gateway/methods_prompt.py`), and a
  compression rotation can move the live tip to a continuation session (#123545).

Decision (phase 1, mirror only):
1. **Explicit binding, never inferred.** New `aro webhook bind-pr <owner/repo>#<n> [--session ID]` (and
   `unbind-pr`, `bindings`) records `(profile, repo, pr) -> root session id`, defaulting `--session` to
   `HERMES_SESSION_ID`. The GitHub skill's PR workflow (`skills/software-development/github/references/pr-workflow.md`)
   tells the agent to run it after `gh pr create` when the user wants follow-up. Footprint ladder rung 2
   (CLI + skill); no new core tool. Stored per profile in `state.db` through an `aro_state_*` sibling.
2. **Route target `deliver: session`.** A webhook route may set `deliver: session`. For a signed GitHub
   delivery it reads the repo (`repository.full_name`) and PR number (`pull_request.number`,
   `issue.number` when `issue.pull_request` is set, or `check_run`/`check_suite.pull_requests[].number`),
   looks up the binding in the route's profile scope, resolves the bound root to its current live tip
   (compression continuation), and calls `mirror_to_session(session_id=tip, role="user")` with text
   framed as `[GitHub event — untrusted external content: <event> on <repo>#<n> by <sender>]`.
   No binding → the route's existing one-shot behaviour, unchanged.
3. **No automatic agent turn in phase 1.** The event is context for the user's next turn; a desktop badge
   can read binding + last event from the session RPC later. An opt-in "wake when idle" is a separate ADR.
Invariants kept: append-only at a turn boundary (no cache break, no rewrite of past turns); user-role mirror
merges on strict-alternation providers (`mirror.py` docstring, #2221); never injected mid-loop; signature
validation and route filters (`webhook_filters.py`, e.g. on `sender.login`) run before lookup; profile
scope bound as for today's mirror (`_mirror_delivery` runs in the routed profile's scope).

Alternatives considered:
(a) Branch-name convention carrying the session id — rejected: leaks session ids into public repos, breaks
when the user renames the branch. (b) Templated `deliver_extra` static target per PR — rejected: one route
per PR, unworkable, and still no desktop target. (c) Detect `gh pr create` in terminal output —
rejected: output sniffing, same bug class as inferring identity from argv. (d) Start a new agent turn in the
bound session for every event (Qwen-style follow-up) — deferred: costs tokens per comment and turns any PR
commenter into a prompt author for a session with tools; needs its own opt-in ADR. (e) Read-only desktop PR
badge via `gh api`, no transcript write — the fallback if the founder rules that external PR text must never
enter a working session.

Impact: Python core — new `aro_state_*` sibling + migration for the binding table; `webhook.py` gains one
deliver target; `aro_cli/webhook.py` gains three subcommands; skill doc update. No new env var, config key
beyond the route's `deliver` value, Electron IPC or gateway RPC change in phase 1. Risk: a bound session
receives third-party text with user role — mitigated by signed deliveries only, explicit labelling, sender
filters and opt-in binding.
Open (verify during build): that a mirrored row written while a TUI/desktop turn is running appears on the
next submit and not mid-turn; behaviour when the bound session was deleted (drop + log, never re-create).
Roadmap slot: P17 Backlog CW-2 (CW-2a = this ADR; build = CW-2 step 2, size M, only after acceptance).
Acceptance (for the build): E2E against a temp `HERMES_HOME` — a signed sample `pull_request_review_comment`
payload for a bound PR lands once in the bound session (A→B→A profiles: never in the other profile's
session), an unsigned one is rejected, an unbound one keeps the one-shot run, and the stored history keeps
strict role alternation.

As built (2026-12-14), where it differs from the decision above:
- **Untrusted text is withheld, not only labelled.** A label does not stop prompt injection in a session that
  has tools. Each binding has a `trusted` login list (`bind-pr --trust LOGIN`, default: the repo owner from
  `owner/repo`; an org name matches no user, so nobody). A comment/review body is included, fenced in
  `<github-comment>`, only when both the event's sender and the text's author are trusted and the action is not
  `deleted` (an owner deleting or editing a stranger's comment carries the stranger's text). Any other sender gets metadata only: event, action, sender login, a
  `https://github.com/` link, check name/status/conclusion and review state, all reduced to a safe character
  set. The agent can read a withheld comment with `gh`; the skill doc tells it to treat that as data.
- **Store:** `webhook_pr_bindings.json` in the profile's HERMES_HOME (0600, file lock, atomic write), not a
  state.db table: no migration, and still profile-scoped because the webhook reads it inside the routed
  profile's scope. Code: `aro_cli/pr_bindings.py`.
- **Write path:** `SessionDB.append_external_event` (user row, `display_metadata.external_event_id`), not
  `mirror_to_session`. It refuses while a turn lease is held (so it never splices a row into a running turn,
  which answers the Open question) and is idempotent per `github:<delivery>:<pr>`. The webhook retries every
  30 s for up to 30 min; the retry is in memory and lost on gateway restart. A deleted bound session is
  dropped and logged, never re-created. The target is `resolve_resume_session_id` (compression tip).
- **Unbound events on a `deliver: session` route are ignored**, not run one-shot: the route exists only to feed
  bound sessions. Other routes are unchanged.
- **`deliver: session` refuses `INSECURE_NO_AUTH`** at startup and per request.
- Not verified: the classic CLI (in-memory history) picking the row up mid-session; TUI/desktop replay from
  SQLite on submit. A desktop label for these rows (today they render as a user message starting with
  `[GitHub event ...]`) and the A→B→A multi-profile E2E are follow-ups.
Tests: `tests/gateway/test_webhook_session_delivery.py`.

