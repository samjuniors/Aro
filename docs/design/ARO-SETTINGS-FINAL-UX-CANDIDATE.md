# OLYQA Settings — Final UX candidate (source implementation, not production acceptance)

**Branch:** `feature/aro-settings-final-ux-review` (stacked on `integration/aro-settings-s0-s4-review`). **Status: DRAFT / review-only; do not merge or release before tests.**

## User-facing experience implemented

- A contextual **Overview** is the safe Settings entrypoint for navigation without disturbing existing `?tab=` deep links, project data or Codex-style outer workspace geometry.
- Start here: model/fallback, accounts/providers, workspace/project boundaries and approval preferences.
- Make OLYQA yours: canonical Appearance themes, OLYQA Companion (single pet/voice/agent-status presentation), notifications.
- Explore when needed: Memory & Privacy, conditional local model discovery, Advanced/Developer and About/Updates.
- An expandable **More settings** cluster reveals optional/specialist destinations (Browser, Voice engines, Gateway, etc.), while active deep-link destinations remain directly visible. The original routes and child pages are never deleted.
- All three new navigation labels (`overview`, `moreSettings`, `fewerSettings`) are defined in the existing supported locale packs; longer Overview body copy still requires translation review.
- The OLYQA Companion settings page exposes three existing supported Voice schema subpages (Conversation, Microphone & Transcription, Spoken Replies). These are *navigation only*: selecting them does not request microphone permission, start recording or change a backend provider.
- A complete raw-config export now asks for explicit approval with a warning that it may contain secrets; it continues to preserve full backup data and does **not** claim a sanitized export. The separate config-import structural validator remains in place.

## What stays protected

OLYQA product identity; silver ribbon brand mark; existing Codex-style workspace shell; source-of-truth backend schema; per-profile config routes; credentials/vault separation; sandbox/approval restrictions; optional Petdex gallery and STT/TTS backends; existing AroMain branch. Hermes stays a separate upstream/backend integration and is not the OLYQA brand. Palette remains *deferred* until founder acceptance.

## UX rules encoded

1. Basic tasks reachable from Overview in one action; search can find the full catalog.
2. Optional pages hidden from the **primary navigation**, not deleted; a saved deep link to a specialist page still works.
3. Local-model shortcut displayed only if the existing local-model availability atom is enabled.
4. No optimistic/unverified claims of authentication, quota, microphone permission or effective runtime policy in the Overview.
5. Single Companion visual host with an optional selected pet skin, including independent voice consent. Native Windows voice/pet behavior remains a separate QA gate.
6. Accessible button names, real buttons instead of inert labels, reduced-motion transition overrides, and existing settings components and spacing.

## QA evidence & limitations

- Code committed remotely in a separate branch with `contextual-navigation.test.ts` and extended `companion-presentation-settings.test.tsx`. These tests and the full typecheck/lint/Playwright suites are **written but not executed** on the target app.
- The interactive single-file **HTML design preview** delivered with the user response is an approximation of the final interaction hierarchy. It does **not** connect to OLYQA's API, load actual provider availability, persist account settings, or prove rendered Windows fidelity. No screenshot of the real application was captured because the connected PCs are offline.
- Remaining required native checks: keyboard and screen-reader, narrow window, 100/125/150% Windows scaling, dark/light, real microphone consent and TTS, Petdex pop-out/focus/drag, config import/export, legacy links, provider authentication, actual backend policy and CI.
- CI initial runner-start failures are tracked separately in [OLYQA QA #25](https://github.com/samjuniors/Aro/issues/25); do not interpret these as passing tests or compilation failures.
- S0 source consumer map, S1 true backend policy origins/revisions, S5 bundle/token footprint measurement and S6 live Windows acceptance still require additional verification; do not remove underlying optional engines for cosmetic simplicity.

**Next gate:** review this candidate against the HTML preview, address any founder UI feedback on this branch, rerun the integrated suite when CI or Windows is available, then merge only approved tested source PRs into AroMain. After that, resume the canonical OLYQA main roadmap.
