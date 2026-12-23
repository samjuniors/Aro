# Aro onboarding redesign - implementation brief

Owner request: 2026-11-05. Redesign install-to-workspace onboarding for new and returning users.
Authorization: existing local UI implementation requested; preserve backend contracts and all unrelated work.
This brief describes desired behavior independently. Implementers must not read external reference source.

## Product and visual direction
- Retain Aro's existing Codex shell, semantic theme tokens, native system typography, BrandMark and shared controls.
- Operate mode: calm desktop setup, clear task and next action, no marketing hero, decorative graphics or nested cards.
- A shared responsive setup frame provides Aro identity and a truthful three-stage trail: runtime, provider, workspace.
- On wide windows use a restrained side column for orientation and a readable main area for the active task.
- On small windows stack the trail above the task; scroll vertically so controls remain reachable at short heights.
- Use the same frame for runtime choice and provider connection; avoid stacked shadows and blurred backdrops.
- Every locale must resolve new copy using the established translation contract and English fallback where needed.

## Required journeys
1. Fresh install: show existing local-runtime and remote-runtime choices. Put the local path first and make it clear.
   Preserve discovery, install progress, retry, diagnostics, and native operations. No simulated success or changed install logic.
2. Existing runtime: show detected-install copy rather than suggesting installation again. Preserve remote setup and back.
3. New/unconfigured provider: show a concise Aro welcome and three obvious choices: subscription sign-in, API key,
   or explore first. Existing providers remain available; keep OpenAI subscription accessible without expanding a long list.
   Keep all alternatives available through an accessible disclosure. Provider identity must remain the provider's own.
4. Provider lookup unresolved: show a loading state rather than briefly showing an empty credential form.
5. Browser/device/terminal sign-in: preserve existing state transitions, verification/copy/reopen/cancel/retry controls.
   Make the active stage and browser handoff understandable; do not imply successful authentication before confirmation.
6. Key/custom endpoint: reuse the existing ApiKeyForm and its persistence/validation/model discovery contracts.
7. Model confirmation: show the actual connected provider, selected model and available pricing, permit Change,
   then an explicit action to enter the workspace. Keep model assignment scoped to its provider/connection/profile.
8. Returning/configured: bypass onboarding entirely, preserving sessions and active work. Never add a welcome-back wall.
9. Returning/deferred: keep durable skip; opening settings can still configure a provider. A genuine credential wall
   reopens focused recovery with context, not a first-install greeting. Manual add-provider has an immediate close.
10. Free-tier ready: preserve backend-owned acknowledgment and all existing entry options; show actual free-tier state.

## Interaction and implementation constraints
- Keep existing gate, credential, profile, connection and free-tier authorities. Do not add another durable completion flag.
- Keep synchronous double-submit protection. Use brief functional exits (about 180ms) and immediate reduced-motion exits.
- Trail uses current-step semantics, never clickable navigation to unfinished steps or invented percentage progress.
- Heading structure, labels, focus-visible controls, error/status announcements, RTL, overflow, and keyboard access matter.
- Shared primitives and a small topical frame/CSS module are preferable to expanding facade files or adding dependencies.
- Do not change runtime installation, OAuth mechanics, platform permissions, analytics, billing, or core agent behavior.
- No external code/assets are needed. Do not read or copy external reference implementation or its branding.

## Acceptance evidence
- Existing install, provider, skip, scope, free-tier, and cross-provider model-selection tests still pass.
- At most two new behavior tests: unresolved provider loading and primary subscription visibility/recovery semantics.
- Desktop typecheck and scoped ESLint; actual local visual inspection at wide and compact sizes.
- Verify new-user, configured return, deferred return and requested recovery. Be explicit about mocked auth limits.
- Update the desktop design contract with the setup frame; write bounded implementation and verification evidence.
