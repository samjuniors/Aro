# Decisions index (full records: `docs/adr/NNNN-*.md`, template `docs/adr/0000-template.md`)

| ID | Decision | Status | Where |
| --- | --- | --- | --- |
| D-1 | Integration branch for all later work: merge `ui-port/aro-patches` into `ui-port/2026-10-09`, branch `aro/integration` | ACCEPTED | `docs/adr/0001-integration-branch-strategy.md` |
| D-2 | Files to remove from the tracked tree: remove/move per governance after verification | ACCEPTED | `DOCS-GOVERNANCE.md`, `docs/adr/0002-tracked-leftovers-cleanup.md` |
| D-3 | Historical security-only upstream sync scope; superseded by D-25 | SUPERSEDED | `docs/adr/0003-upstream-sync-policy.md` |
| D-4 | Supported OS list and order for public v1: Windows, then macOS, then Linux | ACCEPTED | `docs/adr/0004-v1-platform-order.md` |
| D-5 | v1 audience posture: public beta, labeled | ACCEPTED | `docs/adr/0005-v1-audience-posture.md` |
| D-6 | Data directory: new `.aro` directory with one-time copy migration from `.hermes` | ACCEPTED | `docs/adr/0006-data-directory-migration.md` |
| D-7 | Update model at v1: auto-update on stable channel with opt-out | ACCEPTED | `docs/adr/0007-v1-auto-update-model.md` |
| D-8 | Backend runtime model: tiered bundled/managed runtime with Windows Store alias defense | ACCEPTED | `docs/adr/0008-backend-runtime-model.md` |
| D-9 | Desktop updater design: channels, cryptographic signatures, atomic staging, and rollback | ACCEPTED | `docs/adr/0009-updater-design-channels-signatures-rollback.md` |
| D-10 | Persistence location for UI-owned data: hybrid model (on-disk `.aro/` + live JSON-RPC session stream + optimistic localStorage cache) | ACCEPTED | `docs/adr/0010-ui-data-persistence-hybrid.md` |
| D-11 | Voice assistant v1 scope: push-to-talk (PTT) only; wake word deferred post-v1; replace ScriptProcessorNode with Web Audio API | ACCEPTED | `docs/adr/0011-voice-v1-scope-push-to-talk.md` |
| D-12 | Telemetry posture at v1: none; qualitative beta feedback only | ACCEPTED | `docs/adr/0012-telemetry-posture-none.md` |
| D-13 | v1 feature scope: 5 vertical slices (Diff Review, Cost HUD, Tasks Board, Browser Preview, IDE Deep Link) | ACCEPTED | `docs/adr/0013-v1-features-shortlist.md` |
| D-14 | Launch languages scope at v1: English (en-US) only; other locales deferred post-v1 | ACCEPTED | `docs/adr/0014-v1-launch-languages-en-only.md` |
| D-15 | Accessibility target: WCAG 2.2 AA across the 10 default user journeys | ACCEPTED | `docs/adr/0015-accessibility-target-wcag-22-aa.md` |
| D-16 | Reference low-end machine baseline: 4-core CPU, 8 GB RAM, integrated GPU (Intel UHD 620 baseline) | ACCEPTED | `docs/adr/0016-reference-hardware-baseline.md` |
| D-17 | Brand and naming: "Aro" (Aro Desktop / Aro Agent by samjuniors) with MIT attribution to Nous Research in NOTICE | ACCEPTED | `NOTICE`, `docs/brand/BRAND.md` |
| D-18 | Code signing strategy: developer/test certs for dry-runs; production ATS & Apple Developer ID keys via CI secrets | ACCEPTED | `docs/adr/0017-release-channels-and-signing.md` |
| D-19 | Release update channels: 3 channels (canary, beta, stable) with atomic staging and rollback | ACCEPTED | `docs/adr/0017-release-channels-and-signing.md` |
| D-20 | Distribution and support: GitHub Releases feed for assets, GitHub Issues & Discussions for support | ACCEPTED | `docs/adr/0018-beta-program-and-support.md` |
| D-21 | Closed beta cohort: 25-50 users, 2-week closed testing; success = 0 fatal crashers & >=80% journey completion | ACCEPTED | `docs/adr/0018-beta-program-and-support.md` |
| D-22 | Release train cadence: bi-weekly beta releases, monthly stable releases | ACCEPTED | `docs/adr/0019-release-cadence-and-channels.md` |
| D-23 | Operational triage SLAs by severity: P0 < 12h, P1 < 24h, P2 < 48h, P3 within 1 release cycle | ACCEPTED | `docs/adr/0020-triage-sla-and-severity.md` |
| D-24 | Upstream (Hermes) security sync routine: automated pre-screening bi-weekly, founder review & cherry-pick | ACCEPTED | `docs/adr/0021-upstream-security-sync-routine.md` |
| D-25 | Aro-owned recurring upstream intake: scan useful changes, adapt selectively, prune unused code in staging, then reviewed merge into `AroMain` only | ACCEPTED (implementation pending) | `docs/adr/0022-aro-curated-upstream-evolution.md` |

Facts carried in from the repo (not decisions): the desktop app is `apps/desktop` (Electron);
design rules are in `apps/desktop/DESIGN.md`; the UI port, design system, and UX assembly
programs are complete (see `MASTER-ROADMAP.md`).

## 2026-11-02 owner-requested roadmap continuation
Owner requested: "create a same rodmap from notion to project so any ai agent know what next working and start finishing the roadmap acording to aro reserch".
Reopen P17.1 intake as substep 17.1.a without renumbering P10–P17. MASTER-ROADMAP.md
owns current execution status; NOTION-SOURCES.json preserves source pages as reference,
not another active plan. F/H milestone prefixes distinguish roadmap and handoff numbering.
Consolidated HEAD is 0c9d610b9c; historical local passes do not certify remote G0 or release.

## 2026-11-03 - Automatic STT display
Owner selected: Show Automatic and keep provider fields accessible through explicit links; add resolved status later. ADR: docs/adr/0023-stt-automatic-settings-display.md. P17.1.e only; no new endpoint, credential fetch or persisted provider sentinel.

## 2026-11-03 - Model bounded-speed presentation approved
Owner replied continue after the concrete proposal in docs/research/37-model-speed-presentation.md. Implement read-only Automatic/First turn labels with an existing Advanced editor link; retain static switch and backend modes. No new endpoint or config normalization.

## 2026-11-03 - Auxiliary reasoning readback fix approved
Owner replied continue to the audit/readback-fix proposal. ADR0024 accepted: project recognized values through the canonical parser on GET; preserve unknown text and existing omitted/null/write/runtime contracts. No config migration or new API surface.

## 2026-11-03 - Auxiliary reasoning disclosure approved
Owner replied continue after research38 recommendation. Implement known-false metadata note and explicit Edit reasoning override, preserving High/Off/inherit and unknown/true editing. No backend or default change.

## 2026-11-03 - Fresh-agent handoff and intervening requests
Owner requested resumable handoff and the ability to insert work then return to the roadmap. HANDOFF.md routes new agents; MASTER-ROADMAP.md remains execution authority and owns interruption bookmarks. PROGRAM sections14/15/18 preserve dirty work, completed steps and next/edit/fix control; explicitly requested automatic return is honored up to formal gates.

## 2026-11-03 Onboarding UI cleanup (intervening request)
Owner requested: "First do onbording or cleans user interface onboarding minimilistic and professional acording to codex ui or use openai sdk, then resume the roadmap."
Executed under PROGRAM section 18: removed cuneiform/scramble glitch decorations and custom bracket buttons in favor of standard Codex UI button and clean status labels; cleaned FeaturedProviderRow of arc-border and dither artifacts; prioritized OpenAI in API_KEY_OPTIONS for direct OpenAI / OpenAI SDK setup; verified 46 UI tests + 9 doctor tests PASS; resumed roadmap at Item 16.

## 2026-11-28 - D1: Aro Workbench is the single visual identity
Owner chose "Aro Workbench" for decision D1 in docs/research/51-aro-vs-claude-code-ux-audit-and-production-plan.md. Aro Workbench tokens (DESIGN.md, src/aro/tokens.css) are the only skin; the Codex parity skin (src/aro/codex-*.css) is retired in plan Phase 2 by migrating any still-needed geometry onto Workbench tokens, then deleting it. Supersedes the 2026-11-03 "according to codex ui" onboarding direction for visual styling. D2 (UI sans) and D3 (rail merges) remain open.

## 2026-11-28 - D2: Geist is the single UI sans
Owner chose "Geist (current)" for D2 in docs/research/51. UI text uses Geist Sans (bundled); JetBrains Mono stays the mono voice; Space Grotesk only via --font-display for brand/hero headings. Aro themes nord, paper and ink move from Inter / DM Sans to Geist. Legacy upstream palette themes (github, nous, catppuccin, cyberpunk, ...) keep their own stacks, and the user chat-font picker is unchanged.

## 2026-11-28 - D1 premise correction (pending owner)
The 2026-11-28 D1 entry assumed the Codex skin was a separate parity skin that could be deleted. It is the only shell layout (main.tsx sets data-aro-shell='codex' unconditionally; default theme id is 'codex'). D1 stands as "one Aro identity", but the implementation is rename-not-delete; see docs/research/51 section 9. Default palette choice is open.

## 2026-11-28 - D1 resolved: Aro Signature (graphite/silver/lime) is the default identity
Owner kept the current default palette ("Aro Signature", internal theme id `codex`: graphite, satin silver, restrained lime) over Obsidian iris. The shell layout under `data-aro-shell='codex'` is the Aro shell and stays. Renaming the internal `codex` ids (theme id, shell attribute, `.aro-codex-*` classes, `codex-*.css` files) is deferred to the deep-rebrand TODO (docs/research/04-rebrand-log.md): no user-visible text says Codex (the picker label is already "Aro Signature"), while the theme id is persisted in localStorage and per-profile skin prefs and would need a migration for zero visible gain.

## 2026-12-03 - ADR-0031: SEC-01 two-stage bootstrap, deferred dotenv hydration, and per-stable-profile reader lease foundation
Owner approved `"OK START"` for ADR-0031 (`docs/adr/0031-sec01-two-stage-bootstrap-and-profile-lease.md`). Authorizes removing module-import-time `load_hermes_dotenv()` across `aro_cli/main.py`, `tui_gateway/server.py`, `gateway/run.py`, `run_agent.py`, `cli.py`, and `aro_cli/doctor.py`, adding Stage 1 stdlib registration + Stage 2 per-stable-profile reader lease coordination (`aro_cli/profile_lease.py`), wiring multiplex hot-add/unserve/compute-host/direct-reader/bridge-env boundaries, and adding import-order/lease test suites. Gate A remains INACTIVE and Gate B / production migration remain DISABLED.

## 2026-12-21 - Agent instruction files may be trimmed for context size
Founder (Sam) approved on 2026-12-21 ("Yes to both", PR #167). This reverses the 2026-10 `DOCS-GOVERNANCE.md` proposal that root `AGENTS.md` stays "untouched except one pointer line": it was 53 KB, loaded at every Claude Code session start, and Codex cut it at its 32 KiB budget. Root `AGENTS.md` may move detail into on-demand files under `docs/engineering/agents/` when each moved section keeps a stub with its core rule and nothing is deleted. Finished history in `HANDOFF.md` and `MASTER-ROADMAP.md` moves verbatim to `evidence/handoff-history/` and `evidence/roadmap-history/`; the live files keep status, return points and pointers.
