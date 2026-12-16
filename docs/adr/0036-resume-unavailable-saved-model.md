# ADR 0036: A chat whose saved model can't run resumes on the profile default, visibly
Status: proposed
Date / Author: 2026-12-16 / scheduled competitor watch (CW-11), awaiting founder review
Context: CW-11 asked what resume does when a chat's stored model/provider is no longer available
(Antigravity 2.40 and Kimi Code 2.7.3 fixed the same class). Verified 2026-12-16 on AroMain 75deda86 by
calling `_stored_session_runtime_overrides` + `_resolve_agent_model_runtime` against a temp HERMES_HOME
(profile default `openrouter`):
(a) a known provider with no credentials (`anthropic`) hard-fails with `AuthError` unless a fallback
chain is configured, so the chat cannot send again until the user switches model by hand;
(b) a removed/renamed provider that `canonical_custom_identity` cannot heal was blanked, so the stored
model (and, for custom providers, the stored endpoint snapshot) silently went to the profile's provider,
with no notice; the docstring said "falls back to the configured default" but only the provider did.
Decision: (1) when healing fails, keep the stale provider name and drop the stored `base_url`/`api_mode`,
so resolution fails instead of recombining; (2) in `_resolve_agent_model_runtime`, when a dict model
override (resumed row or earlier `/model` pick) fails with `AuthError` after the configured fallback
chain, resolve the profile default and attach the existing one-shot `_fallback_notice`
(`pre_agent_fallback_notice` wording, shown on the first reply). If the default fails too, the
original error is raised.
Alternatives considered: (a) keep hard-failing and only improve the error text — rejected, the chat
stays stuck; (b) drop the whole override silently — rejected, a model swap the user can't see;
(c) rewrite the stored row to the default at resume time — rejected, the row is updated anyway by the
normal post-build persist, and past turns must not be touched.
Impact: `tui_gateway/server.py` only (TUI + Desktop resume and rebuild). No RPC, schema, config, env var
or system-prompt change; no cache break (the notice is a status line, not a message). Transient
rate-limit `AuthError`s also fall back with the same visible notice, as the fallback chain already does.
CLI `--resume` (`aro_cli/cli_model_switch_mixin.py`) not changed in this step — follow-up if wanted.
Roadmap slot: P17 Backlog CW-11.
Acceptance: `tests/tui_gateway/test_resume_unavailable_model.py` (red on base, green here) and the
updated `test_custom_provider_session_persistence.py::...test_unrecoverable_provider_keeps_name_drops_stale_route`.
