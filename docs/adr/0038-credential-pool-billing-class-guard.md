# ADR 0038: Billing-class guard on credential-pool rotation
Status: proposed
Date / Author: 2026-12-18 / scheduled competitor watch (CW-14), awaiting founder review

Context: Claude Code 2.1.348 (2026-12-15) stops before continuing a chat on another account. Step 1 of CW-14
checked Aro: when a pool holds a subscription (OAuth) credential and an API key for the same provider (the key is
often auto-seeded from an environment variable), a 429/402 on the subscription rotates the live session onto the
key in `agent/agent_runtime_helpers.py::recover_with_credential_pool` with only a log line — the user moves from
subscription to metered billing without being told. A new session started while the subscription is benched also
selects the key (`CredentialPool._select_unlocked`). The configured model fallback chain already posts a visible
notice and is opt-in; this ADR is only about the pool.

Decision:
1. A pool rotation from an OAuth entry to an API-key entry posts a one-shot "Billing switch" notice through the
   existing fallback-notice channel (`_buffer_fallback_notice`), so every surface that shows provider fallbacks
   shows it. Same-class rotations stay silent.
2. New `config.yaml` key `credential_pool_allow_metered_rotation` (default `true`, today's behaviour). When `false`,
   `_select_unlocked` drops API-key entries from any pool that holds an OAuth entry, so neither live rotation nor a
   new session lands on the key; the turn fails on the subscription limit with the existing error.

Alternatives considered: (a) block by default — rejected for now: existing users rely on subscription→key
rotation (`tests/agent/test_pool_revert_after_cooldown.py` encodes it), so changing the default needs the founder.
(b) Ask the user before the turn in attended sessions — needs a new approval surface across CLI/TUI/Desktop/gateway;
deferred. (c) Detect unattended runs (cron, rooms) and block only there — useful follow-up; it needs a per-session
signal the agent layer does not have today. (d) An env var — rejected (AGENTS.md: behaviour lives in config.yaml).

Impact: no new tool, no system-prompt change, no RPC/IPC change. One config read per pool selection, only when the
pool holds an OAuth entry. Notice text is English, as are the existing fallback notices.

Roadmap slot: P17 backlog CW-14 (competitor watch 2026-12-16).

Acceptance: `tests/agent/test_credential_pool_metered_rotation.py` (notice on OAuth→key, none on key→key; with the
flag false neither rotation nor a fresh selection picks the key) — red on base, green with the change; the existing
pool/rotation suites pass. Docs: `website/docs/user-guide/features/credential-pools.md`.
Open for the founder: default for unattended runs; whether the model fallback chain should get the same flag.
