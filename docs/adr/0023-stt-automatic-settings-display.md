# ADR 0023: Automatic STT selection in Settings
Status: accepted
Date / Author: 2026-11-03 / Aro program

Context: stt.provider is deliberately absent from defaults. Backend selection is
local-first then available cloud, but Settings assumed local. The existing audio
voice-config endpoint returns credentials for client-direct use and omits provider
identity for relay; it is unsuitable for a Settings display-only request.

Decision: the owner selected "Show Automatic and keep provider fields accessible
through explicit links; add resolved status later" in this chat. Label the unset
provider Automatic, hide provider-specific fields until explicitly selected or
linked, and retain saved values and field-link editing. No new endpoint, credential
request, provider probe, persistence sentinel or backend change.

Alternatives: fetching client-direct config exposes credentials unnecessarily and
cannot identify all relay providers. Copying autodetect into React duplicates backend
policy and cannot know remote-host capabilities. A new status contract is deferred;
it needs a separately reviewed passive/profile-scoped resolver design.

Impact: existing Select and shared page/search predicate; one translated key with
English fallback and regenerated desktop key manifest. No new dependency or token.
Automatic describes an unset selection; it is not a resolved provider or a new
selectable reset action. Returning an explicit selection to unset remains a separate
config deletion contract, rather than saving an empty string with different semantics.

Roadmap slot: P17.1.e. Acceptance: invariant and linked-edit component tests,
Settings/search regression, types/lint, real Electron automatic/explicit-link journey.
