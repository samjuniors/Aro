# ADR 0003: Upstream (Hermes) sync policy
Status: superseded (scope only) by ADR 0022 on 2026-10-28; historical decision retained
Date / Author: 2026-10-19 / Aro Program (Founder Decision D-3)
Context: Aro is a specialized fork of Hermes Agent with custom brand, UI port, and design system. Syncing upstream changes needs a clear policy to manage divergence without breaking custom surfaces.
Decision: Sync security fixes only, cherry-picked on a defined schedule. Upstream feature additions and non-security refactors will not be blindly merged.
Alternatives considered:
- Never sync (rejected: exposes fork to unpatched upstream security vulnerabilities).
- Regular full merges (rejected: high regression surface, constant merge conflicts with Aro-specific UI/brand changes).
Impact: Maintenance overhead limited to security patches; high stability for Aro custom layers.
Roadmap slot: P10.6, P15.1, P17.1.
Acceptance: Security cherry-pick process documented; no unvetted bulk upstream merges.

## Supersession note (2026-10-28)

Owner has changed the decision from *security fixes only* to **automatic upstream discovery and selective Aro-native feature/fix intake**, with pruning on a staging branch **before** any merge into `AroMain`. Read [ADR 0022](0022-aro-curated-upstream-evolution.md) for the active direction. No automatic merge to `AroMain`; continue ADR 0021's security-review discipline.
