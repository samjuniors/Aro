# ADR0025: Aro setup orientation and returning-user entry

Date: 2026-11-05. Visual direction superseded by [ADR0026](0026-reference-exact-install-onboarding.md) after owner review.

## Context
The owner requested a DeepSeek Harness onboarding study and an Aro-matched redesign spanning installation,
login, new users and returning users. Aro already owns install discovery, OAuth/key setup, provider-scoped
model assignment, durable defer, and backend-owned free-tier acknowledgment. Replacing those authorities
would duplicate working behavior. Source research is documented in research45; research44 is an independent
implementation brief passed to a separate implementation session.

## Decision
Extend Aro's existing UI with a responsive setup frame, truthful runtime/provider/workspace orientation,
immediately visible subscription and API-key choices, contextual provider recovery, and brief functional exits.
Configured users bypass setup. Deferred users retain their explicit skip, while genuine credential failures
can request recovery. Optional funding/purpose/detail pages are excluded from the mandatory path.
Reuse Aro components and tokens; no external components, artwork, SDKs or dependencies are necessary.

## Consequences
No account migration, new persistence owner, backend protocol change or agent prompt change is required.
Credential validation, runtime installation, model discovery and existing diagnostic/retry paths remain authoritative.
Verification must distinguish fixture-driven UI interactions from live provider/account authentication.
