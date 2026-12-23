# MASTER-ROADMAP history (moved 2026-12-21)

<!-- Moved verbatim from MASTER-ROADMAP.md on 2026-12-21 (founder decision, see DECISIONS.md) so the
     per-session roadmap read stays small. MASTER-ROADMAP.md still owns live status and return points. -->

## Interruption / return bookmark: SEC-01 entry (2026-11-30 to 2026-12-03)

- 2026-11-30 active owner request: **SEC-01 remains open**. Return point: P17.1
  local continuation, G0 HOLD. Branch feat/aro-ui-audit-vs-claude-code at b8f6d17729;
  preserve uncommitted work. Sticky DPAPI slot ownership, core dotenv writer locking,
  shared-reader legacy denial and a real Windows contending-writer fixture are verified.
  Gate A now filters the retired slot and suffixed aliases after cooperating overlays,
  refuses tested legacy inference and auxiliary routes, and serializes same-home tar export.
  Gate A cannot authorize activation: whole-transfer exclusion, alternate credential readers,
  independent writers and pre-transition workers still block Gate B and installed upgrades.
  See [handoff](../handoff-history/SEC-01-2026-11-30-to-12-03.md#sec-01-gate-a-boundary-check--2026-11-30)
  for evidence and [upgrade procedure](../handoff-history/SEC-01-2026-11-30-to-12-03.md#installed-windows-upgrade--blocked).
  2026-12-02 continuation: supervisor false-`stopped` reporting is fixed locally;
  failed exit verification retains the child/PID, marks unavailable, and blocks replacement
  start. Follow-up audit confirmed the synchronous `stopPromise` barrier already blocks
  racing starts through exit cleanup; the existing race regression covers this. Corrected
  the failed-shutdown test fixture so stdin EOF no longer simulates a successful exit.
  Regression: 12 supervisor tests PASS; full desktop typecheck PASS; scoped ESLint 0 errors
  (31 existing padding warnings across both touched supervisor files); diff check PASS.
  Canonical Python runner is BLOCKED because Windows `bash.exe` launches WSL with no distro;
  no Python tests were run. SEC-01 remains OPEN. Process ownership source audit found no
  production migration caller, no normal Desktop protected-pipe capability, and no common
  launch authority for independent/pre-transition workers. A process-list-only scan is
  racy and unsafe. No process termination or migration performed. Architecture blockers
  and required lease/handshake/legacy-runtime contract:
  docs/security/SEC-01-process-ownership-preflight-2026-12-02.md and
  evidence/handoff-history/SEC-01-2026-11-30-to-12-03.md#sec-01-process-ownership-preflight-design--2026-12-02. Follow-up source
  audit found multiplexed hosts dynamically serve multiple profile homes; lease must be
  per stable profile identity and acquired before initial credential-consuming startup,
  hot-add adapter startup, and released only after full unserve teardown. Every Desktop,
  CLI/TUI, serve/dashboard and compatibility process topology must participate; legacy
  readers block transition. First-pass credential-consumer inventory added to the SEC-01
  design doc: shared secret/dotenv hydration surfaces, Desktop/CLI/gateway/embedded/helper
  process families, and earliest candidate lease seams. Critical finding: `tui_gateway.entry`
  imports `tui_gateway.server` (which can load dotenv and credential helpers) before `main()`;
  lease/bootstrap must happen before that import and before Desktop parent spawn. Inventory
  is explicitly not exhaustive; console wrappers, all hydration callers, cached direct env
  reads, child inheritance/lifetime, rollback and legacy readers remain to be traced. See
  evidence/handoff-history/SEC-01-2026-11-30-to-12-03.md#sec-01-credential-consumer-entrypoint-inventory--2026-12-02. Follow-up
  identified console targets `aro`, `hermes`, `aro-agent`, `hermes-agent`, `aro-acp`,
  `hermes-acp`, plus dotenv/hydration callsites in `aro_cli.main`, import-time
  `tui_gateway.server`, `gateway.run` and embedded/admin modules. Desktop parent worker
  spec currently has no lease acquisition/descriptor. Reader lease must span cached client
  lifetime and credential-bearing children, not only dotenv loading. Full classification
  and wrapper import-graph proof remains open; see SEC-01 design doc and
  evidence/handoff-history/SEC-01-2026-11-30-to-12-03.md#sec-01-console-entrypoint-and-dotenv-seam-follow-up--2026-12-02. Further
  import-order audit found common stdlib-only `aro_bootstrap.py` / compatibility facade,
  but it cannot safely guess resolved profile sets from launch HERMES_HOME. `run_agent.py`
  hydrates dotenv at module import after legacy CLI parse; `tui_gateway.entry` imports server
  (dotenv at import) before main; `gateway.run` hydrates launch-home dotenv at module import
  before multiplex scope activation. `set_multiplex_active` is not an OS lease. Lease
  bootstrap must have no credential-read gap and support a two-stage exact-profile-set
  registration; active-profile and gateway enumeration ordering still require proof. See
  evidence/handoff-history/SEC-01-2026-11-30-to-12-03.md#sec-01-canonical-bootstrapimport-order-audit--2026-12-02. Profile-set
  trace confirms `_servable_profile_homes()` uses `profiles_to_serve` plus servable-identity
  filtering and cannot be duplicated in stdlib bootstrap. `gateway.run` hydrates launch-home
  dotenv at module import before `load_gateway_config_for_runner()` resolves multiplex mode;
  secondary adapters start later. `tui_gateway.server` also hydrates launch-home dotenv at
  import and only activates multiplex secret scope when a secondary is registered. Full
  served-profile lease set therefore needs a safe preflight before import-time hydration and
  atomic validation before credentials; otherwise gateway remains migration blocker. See
  evidence/handoff-history/SEC-01-2026-11-30-to-12-03.md#sec-01-profile-set-resolution-ordering-follow-up--2026-12-02.
  2026-12-03 continuation: closed all six SEC-01 inventory completeness gaps and documented
  the testable two-stage bootstrap & per-stable-profile lease contract in
  docs/security/SEC-01-process-ownership-preflight-2026-12-02.md (Gate A/B remain off).
  2026-12-03 follow-up: installed & verified Orbit-Core 0.33.1 (`--scope machine --hosts auto`;
  `orbit_mcp.py` stdio handshake exit 0; host restart needed for live IDE MCP tools). Fixed
  the two pre-lease foundation gaps: `hermes_cli/main.py` + `hermes_cli/__init__.py` +
  `hermes_bootstrap.py` bootstrap ordering/compat facade, and `aro_cli/update_cmd_windows.py`
  canonical entry matchers (`aro_cli.main`/`aro`/`aro.exe` + `hermes_cli.main`/`hermes`/`hermes.exe`).
  Post-edit verification via Git Bash (`HERMES_PYTHON=.../.cache/stt-test-env/Scripts/python.exe`):
  6-file suite (`test_hermes_bootstrap.py`, `test_process_identity_canonical_matchers.py`,
  `test_compute_host_{borrowed_lease,routed_secret_hydration}.py`,
  `test_{launch_profile_scope_fallback,startup_launch_profile_hooks_scope}.py`) -> 66 passed,
  0 failed, 5 Linux skips (exit 0); `check_profile_scope_patterns.py` -> 0 findings.
  2026-12-03 ADR-0031 foundation: documented and registered ADR-0031 (`docs/adr/0031-sec01-two-stage-bootstrap-and-profile-lease.md`), implemented Stage 1 (`SEC01_LEASE_PROTO=1` in `aro_bootstrap.py`), created OS per-stable-profile reader/exclusive lease module (`aro_cli/profile_lease.py`), removed import-time `load_hermes_dotenv()` across all 6 core Python entrypoints plus hidden import-time secret/dotenv readers (`router/__init__.py`, `gateway/run.py` deprecation warning, `commands_completion.py`), wired multiplex/compute_host/auxiliary_client/secret_scope/aro-ipc.ts boundaries, and added `tests/aro_cli/test_sec01_bootstrap_and_leases.py`.
  2026-12-03 Preflight & Gate A (A1–A3) closure: added Windows PEB `SEC01_LEASE_PROTO` export (`aro_bootstrap.py`), OS-locked `.profile-reader-claims/<pid>.json` (`profile_lease.py`), fail-closed `provider_key_transition_preflight.py` (`21/21` subprocess/adversarial tests), A1 transfer leases across `profiles.py`/`backup.py`/`profile_distribution.py`/`agent_import.py`/`agent_import_sync.py`/`aro-migration.ts`, and A2/A3 fencing across `dump.py`/`doctor_live.py`/`doctor_config.py`/`setup_tts.py`/`status.py`.
  2026-12-03 Gate B (Milestone 2) implemented & verified after Gate A sign-off: wired Python readiness/catalog (`tui_gateway/protected_openai.py`, `aro_cli/main.py`, `model_switch_providers.py`, `config_env.py`), `aro_cli/provider_key_migrate_entry.py` + `retire_legacy_openai_slot_exclusive`, Electron broker/IPC (`provider-key-broker.ts`, `provider-key-ipc.ts`, `main.ts`, `preload.ts`), and status-only Settings/Onboarding Windows Vault UI (`windows-provider-vault.tsx`, `credential-key-ui.tsx`, `model-settings.tsx`, `onboarding`).
  Post-edit verification: 15-file SEC-01/Gate B Python suite -> `182 passed, 0 failed, 11 skipped` (`exit 0`); `node --test` (`provider-key-vault`, `provider-key-gate-b`, `provider-key-prompt-build`) -> `14 passed, 0 failed` (`exit 0`); Electron platform Vitest -> `26 passed` (4 files); Settings UI Vitest -> `61 passed` (4 files); `check_profile_scope_patterns.py` -> `0` findings; `ruff` -> clean; ESLint on Gate B files -> `0` errors.
  Next exact work: Milestone 3 — interactive unlocked desktop run of `provider-key-entry.spec.mjs`, Windows NSIS installer candidate packaging (`dist:win:exe`), and disposable Windows VM upgrade & forensic verification (requires VM).
  Current checkout HEAD is b4fc5f8e0575287d5c2603663325259b4057917b with the existing
  dirty tree preserved; the older b8f6d17729 reference below is historical.
  P0-1/P0-2 and SEC-02–06 remain separate.

## Interruption / return bookmark: competitor watch 2026-12-09 to 2026-12-17

- 2026-12-09 scheduled competitor watch (side task, branch `competitor-watch`): proposed backlog items CW-1..CW-5 added to
  `phases/P17-operate-and-evolve/ROADMAP.md` Backlog — proposed, awaiting founder approval. Evidence:
  `evidence/competitor-watch/2026-12-09.md`, ledger `evidence/competitor-watch/LEDGER.md`. No product code changed.
  Return point unchanged: Active phase/step above.
- 2026-12-10 competitor watch: CW-6 proposed, CW-2 re-ranked (evidence `evidence/competitor-watch/2026-12-10.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  none open (CW-5 #65 merged 2026-12-10). Return point unchanged.
- 2026-12-11 competitor watch: CW-7 proposed; CW-6 remains a draft implementation (evidence `evidence/competitor-watch/2026-12-11.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-6 https://github.com/samjuniors/Aro/pull/77 (branch `aro/cw-2026-12-11-credential-store-redaction`). Return point unchanged.
- 2026-12-12 competitor watch: CW-8..CW-10 proposed; CW-6 (#77) merged 2026-12-11 (evidence `evidence/competitor-watch/2026-12-12.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-8 https://github.com/samjuniors/Aro/pull/99 (branch `aro/cw-2026-12-12-mcp-secret-redaction`). Return point unchanged.
- 2026-12-13 competitor watch: CW-2a (PR → session binding ADR) and CW-11 proposed; CW-8 (#99) merged 2026-12-12
  (evidence `evidence/competitor-watch/2026-12-13.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-2a https://github.com/samjuniors/Aro/pull/109 (branch `aro/cw-2026-12-13-pr-session-binding-adr`, ADR 0035, doc-only).
  Return point unchanged.
- 2026-12-14 competitor watch: CW-12 (goal spend cap) proposed; CW-10 verified and implemented
  (evidence `evidence/competitor-watch/2026-12-14.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-2a https://github.com/samjuniors/Aro/pull/109 (branch `aro/cw-2026-12-13-pr-session-binding-adr`, doc-only);
  CW-10 https://github.com/samjuniors/Aro/pull/110 (branch `aro/cw-2026-12-14-context-files-panel`, desktop renderer only). Return point unchanged.
- 2026-12-15 competitor watch: CW-13 (catastrophic-delete floor spelling gaps) proposed; CW-10 (#110) merged 2026-12-14; CW-2a (#109)
  superseded by #113 (evidence `evidence/competitor-watch/2026-12-15.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  none open (CW-13 merged via #129 on 2026-12-15, superseding #121). Return point unchanged.
- 2026-12-16 competitor watch: CW-14 (billing-class guard on model fallback) proposed; CW-12 re-ranked to next pick; CW-11 verified and
  implemented (evidence `evidence/competitor-watch/2026-12-16.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-11 https://github.com/samjuniors/Aro/pull/132 (branch `aro/cw-2026-12-16-resume-unavailable-model`, `tui_gateway/server.py` + ADR 0036). Return point unchanged.
- 2026-12-17 competitor watch: CW-15 (MCP server events into the running session, verify first) proposed; CW-14 re-ranked to next
  pick; CW-12 verified and implemented (evidence `evidence/competitor-watch/2026-12-17.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-11 https://github.com/samjuniors/Aro/pull/132 (branch `aro/cw-2026-12-16-resume-unavailable-model`, `tui_gateway/server.py` + ADR 0036);
  CW-12 https://github.com/samjuniors/Aro/pull/145 (branch `aro/cw-2026-12-17-goal-token-cap`, `aro_cli/goals.py` + `/goal cap` + ADR 0037;
  ADR number 0037 chosen to avoid #132's 0036). Return point unchanged.

## Interruption / return bookmark: completed onboarding interruption (2026-11-03)

- Status: interruption completed; resumed roadmap continuation at Next exact work item 16.
- Completed intervening request: clean up onboarding UI to be minimalistic and professional
  according to Codex UI and prioritize OpenAI / OpenAI SDK key configuration; completed 2026-11-03.
  Evidence: evidence/onboarding-codex-cleanup-2026-11-03.md; 46 UI tests (6 files) + 9 doctor tests
  PASS, full typecheck PASS, scoped ESLint PASS.
- Return point: Next exact work item 16, auxiliary inheritance wording versus runtime precedence.

## Next exact work items 1-35 (all DONE or COMPLETE)

Numbering is preserved; new items in MASTER-ROADMAP.md continue at 36.

1. DONE: local source mirror, historical preservation and cross-link validation; evidence/roadmap-sync-2026-11-02.md.
2. DONE: 35 intake/lifecycle/profile tests passed via scripts/run_tests.sh on this HEAD;
   record precise results and any environment blocker in evidence/roadmap-sync-2026-11-02.md.
3. G0 diagnosis DONE; account payment/spending-limit blocker confirmed, AroMain unprotected. Owner deferred remote remediation; keep HOLD.
4. Eight backend inventory rows DONE locally: memory (80 passed/3 skips), output (46 passed/14 Linux skips), URL policy (72 passed).
5. Settings component gate DONE (17 passed) and current-source Electron navigation/persistence/export/narrow journey DONE (1 passed).
6. Dynamic memory-provider and terminal-backend consumer/contracts DONE locally: 81 distinct checks passed, including 2 new real two-profile API invariants.
   Evidence: evidence/provider-terminal-2026-11-02.md; live services and interactive picker journeys remain pending.
7. GPT-Live mode-aware Settings DONE locally: invariant proved red, then 62 UI tests, 14 selected backend checks, full typecheck/lint/build and1 extended real Electron journey PASS.
   Evidence: evidence/voice-mode-2026-11-02.md. STT presentation subsequently completed in item8; resolved status deferred.
8. DONE locally (17.1.e): audited profile-scoped audio/client-direct resolvers; owner chose Automatic presentation and deferred resolved status (ADR0023).
   Unset STT selector remains reachable despite missing backend schema; no local assumption or implicit provider write.
   Evidence: evidence/stt-automatic-2026-11-03.md;64 UI checks,94 backend checks and1 real Electron journey PASS; typecheck/lint/build PASS.
9. DONE bounded Model/provider-relevance consumer audit: reasoning/speed metadata, sparse persistence and shared backend resolvers traced.
   Evidence: evidence/model-relevance-2026-11-03.md;47 frontend and15 backend tests PASS, including real A-to-B-to-A profile writes. No runtime change required by this audit.
10. DONE: reproduced unchecked Fast presentation for both persisted auto/cold (two temporary presentation assertions failed); retained no-write invariants pass.
   Evidence: evidence/model-speed-proposal-2026-11-03.md;36 Model Settings and5 backend tests PASS. Proposal: docs/research/37-model-speed-presentation.md.
11. DONE locally after owner continue: bounded-mode policy labels and existing Advanced/Runtime edit link implemented; static switch and backend modes preserved.
   Evidence: evidence/model-speed-labels-2026-11-03.md;52 UI checks,2 translation checks and1 real Electron journey PASS; complete typecheck/scoped lint PASS.
12. DONE bounded auxiliary consumer/inheritance audit;41 frontend and14 backend checks PASS. Real Alpha-to-Beta-to-Alpha route reproduction found YAML false read as null, causing Apply to clear explicit reasoning disable.
   Evidence: evidence/auxiliary-audit-2026-11-03.md; production unchanged. Proposed ADR: docs/adr/0024-auxiliary-reasoning-readback.md.
13. DONE locally after owner continue: ADR0024 read projection implemented with canonical parser; unknown values inspectable, GET read-only and POST omitted/null semantics preserved.
   Evidence: evidence/auxiliary-readback-2026-11-03.md;15 backend and42 UI tests plus1 real Electron journey PASS; complete typecheck/scoped lint/build PASS.
14. DONE bounded auxiliary capability audit: known-false draft still shows all effort controls; saved overrides survive draft changes. Temporary desired-presentation check failed;44 UI and14 backend checks PASS for retained contracts.
   Evidence: evidence/aux-capability-audit-2026-11-03.md. Proposal: docs/research/38-auxiliary-reasoning-capabilities.md; production unchanged.
15. DONE locally after owner continue: known-false auxiliary drafts use metadata note/explicit disclosure; unknown/true retain editing. High/Off/inherit, identity reset and no-write reveal verified.
   Evidence: evidence/aux-disclosure-2026-11-03.md;47 UI,17 backend,2 translation checks and1 real Electron journey PASS; complete types/scoped lint PASS.
16. DONE: audited inherit main model effort wording against actual auxiliary reasoning precedence; confirmed unset effort resolves to route/model default, not main model effort. Owner approved Option 1: updated inheritMainEffort to 'inherit · route default'.
   Evidence: evidence/aux-inheritance-audit-2026-11-03.md; 41 UI checks, 2 translation checks, and 3 backend tests PASS; research note docs/research/39-auxiliary-reasoning-inheritance-audit.md.
17. DONE: audited PR-C progressive disclosure and PR-D provider separation; verified Model/Voice conditional controls vs Advanced knobs, and mapped Nous Portal billing separation from provider-agnostic Aro workbench.
   Evidence: evidence/pr-c-pr-d-audit-2026-11-03.md; 95 billing and 41 model tests PASS; research note docs/research/40-pr-c-progressive-disclosure-and-pr-d-provider-billing-audit.md.
18. DONE: audited PR-D implementation and PR-E backend deprecation guard; updated logged-out billing copy in en.ts to clarify that direct API key providers and local models are managed through their respective services while preserving 'Connect your Nous account' title and existing tests; audited all 25 rows in docs/research/31-settings-inventory.csv confirming zero backend deprecations or deletions are approved.
   Evidence: evidence/pr-d-pr-e-audit-2026-11-03.md; 95 billing and 2 translation checks PASS.
19. DONE: completed runtime screenshot capture and visual smoke matrix for Settings: desktop/narrow, keyboard, offline, first provider, connected provider, local/remote and missing capabilities. 9 Playwright journeys PASS, 15 screenshots saved to .cache/settings-smoke-matrix/. Verified safety stays visible and canonical Codex UI layout is intact.
   Evidence: evidence/settings-runtime-smoke-2026-11-03.md; H-M2 Settings audit milestone complete.
20. DONE: Capability gap audit and native improvements (F-M2/G2, F-M3/G3; H-M4/G4) — revalidated five candidates from docs/research/36 against current consolidated code (reversible registration, per-agent/tool scope, typed subagent lifecycle, session replay, optional harness experiments). 189 tests PASS across 12 files in 49.0s. Confirmed zero capability gaps requiring duplicate managers, event stores, or external dependencies.
    Evidence: evidence/capability-gap-audit-2026-11-03.md.
21. DONE: Cross-surface interactive reconnect/approval acceptance (Desktop/Web/CLI/TUI/headless contracts) — verified remaining cancellation/session replay and interactive reconnect/approval handling across surfaces. 110 backend tests (10 files) PASS; 2 real Electron E2E specs PASS (codex-session-recovery, batch-clarify). Confirmed zero missing seams or failing invariants on consolidated HEAD.
    Evidence: evidence/cross-surface-acceptance-2026-11-03.md; Capability milestone (F-M2/G2, F-M3/G3, H-M4/G4) complete.
22. DONE: Consolidation and release preparation (F-M5/G5, H-M6/G6) — completed Aro identity sweep across Desktop, Web, CLI, TUI, and core persona; verified NOTICE and upstream MIT origin notices, emerald ASCII banner (14 tests PASS), build.mjs packaging (24.7s), npm run typecheck (exit 0), 154 Vitest tests PASS.
    Evidence: evidence/consolidation-identity-audit-2026-11-03.md; Consolidation audit complete.
23. DONE: Final milestone presentation & founder release gate decision (F-M5/G5, H-M6/G6; G0 HOLD) — presented consolidated milestone report to founder. Founder approved continuation. All 23 exact work items across Notion roadmap continuation, Settings audit, onboarding Codex UI cleanup, capability gap audit, cross-surface acceptance, and consolidation identity sweep are complete and verified with local green evidence. G0 remote CI/protection remains on HOLD until remote accounts are unblocked; local tree preserved on feature branch codex/notion-roadmap-continuation.
24. COMPLETE: P17.1 roadmap continuation items fully executed. Ready for staging, packaging, or release authorization upon founder instruction.
25. DONE: M4 / G4 Optional Aro Harness Lab — implemented isolated, sandboxed evaluation harness (evals/harness_lab) with 4 frozen non-sensitive tasks, budget caps, credential isolation, and Propose-Probe-Compose loop (k <= 2); 8 unit/integration tests PASS in 0.79s; zero production self-modification.
    Evidence: evidence/harness-lab-audit-2026-11-03.md; G4 PASS.
26. DONE: Phase 13–17 Typography Unification & Token Standardisation — audited all 25+ views in `apps/desktop/src/aro/`, eliminated 100% of residual stock `text-xs`/`text-sm`, and enforced canonical `--aro-text-*` and `--aro-shadow-*` tokens across workspace, diagnostics, diff review, settings, navigation, and the live design system.
27. DONE: Worktree Consolidation & Branch Reconciliation — consolidated and verified all 9 secondary worktrees (`codex/aro-floating-composer`, `feature/aro-chat-stream-polish`, `integration/aro-settings-windows-acceptance`, etc.) into `AroMain`. Pruned all detached worktrees from Git.
28. DONE: Design System Ratchet Hardening & Release Packaging — eliminated all arbitrary text sizes and raw shadows in host components (14 files dropped completely from `no-raw-visuals.baseline.json`), verified zero TypeScript/vitest errors, tested live Electron boot, and successfully built standalone Windows NSIS installer (`Aro-0.0.0-x64-setup.exe`, 125 MB).
29. DONE: Backend Runtime Resolution Rebrand & Allowlist Alignment — updated 60 allowlist paths and platform exclusions from `hermes_cli`/`hermes_platform`/`hermes_constants` to `aro_cli`/`aro_platform`/`aro_constants` in `tests/fixtures/resolution_allowlist.json` and `tests/test_managed_runtime_resolution.py`. 8/8 runtime resolution tests PASS; desktop typecheck and Vitest ratchets PASS. Committed and pushed to `AroMain`.
30. DONE: Windows Desktop E2E Integration Suite & Ambient Isolation — sanitized ambient `ELECTRON_RUN_AS_NODE` in test runner (`run-tmp.ts` and `fixtures.ts`) to avoid node argument collision in Electron on Windows; stabilized `workspace-mode-typography` settings body evaluation. Executed and passed 7 core desktop E2E suites (13/13 specs PASS: `boot.spec.ts`, `onboarding.spec.ts`, `boot-failure.spec.ts`, `workspace-mode-typography.spec.ts`, `composer-placement.spec.ts`, `palette-shell.spec.ts`, `chat.spec.ts`) exercising live Electron launch, IPC bridge, mock inference server round-trip, steer/queue controls, and settings backup export. Committed and pushed to `AroMain`.
31. DONE: Standalone Packaging Lifecycle & Session Recovery E2E — verified standalone Windows NSIS installer (`Aro-0.0.0-x64-setup.exe`, 125 MB) silent install (`/S /D=<path>`), confirmed complete runtime extraction and clean launch of installed `Aro.exe` (158 MB WS), executed silent uninstallation (`Uninstall Aro.exe /S`) with 100% cleanup; sanitized `ELECTRON_RUN_AS_NODE` in `test-desktop.mjs`; verified cross-surface session recovery suites `codex-session-recovery.spec.ts` and `batch-clarify.spec.ts` (16/16 cumulative desktop E2E specs PASS). Committed and pushed to `AroMain`.
32. DONE: Founder Release Authorization & Public Beta v1.0.0-beta.1 Published — annotated tag `v1.0.0-beta.1` cut on commit `4f0d178c89` and pushed to `origin`. Published GitHub Release `v1.0.0-beta.1` with distribution assets (`Aro-0.0.0-x64-setup.exe`, `Aro-0.0.0-x64-setup.exe.blockmap`, `latest.yml`) and release notes at https://github.com/samjuniors/Aro/releases/tag/v1.0.0-beta.1. Phase 16 Release Gate 16.3 signed off.
33. DONE: Overview Panel Typography & Polish Standardization — audited and refactored the Overview panel surfaces (`apps/desktop/src/app/right-sidebar/overview-section.tsx`, `apps/desktop/src/app/chat/pinned-summary.tsx`, and `apps/desktop/src/aro/codex-theme.css`). Replaced non-standard arbitrary typography and stock Tailwind text sizes with canonical Aro design system tokens (`text-aro-xs`, `text-aro-sm`, `text-aro-md`, `font-aro-mono`). Replaced un-tokenized raw color classes with semantic tokens (`text-aro-mint`, `text-aro-rose`, `text-aro-sky`, `text-aro-amber`, `text-aro-cyan`, `bg-aro-*-tint`). Standardized file extension badges, churn counters, KPI cards, and checkpoints rollback buttons. Verified zero regressions against design ratchets (`no-raw-visuals.test.ts`, `no-native-title.test.ts`) and clean TypeScript typecheck across all 4 configs.
34. DONE: Production Typography Standardization & Live Badge Streamlining — audited bundled fonts on disk (8 font families: Geist, Inter, JetBrains Mono, Space Grotesk, Cascadia Code, Monaspace Neon, DM Sans, Newsreader). Standardized typography across the desktop app to top-tier AI agent production standards: Geist Sans + Inter for UI/reading/chat (`--dt-font-sans`, `--font-sans`, `--font-aro-sans`), JetBrains Mono for code/terminal/metrics (`--dt-font-mono`, `--font-mono`, `--font-aro-mono`), and Space Grotesk for display/titles (`--dt-font-display`, `--font-display`, `--font-aro-display`). Eliminated legacy Windows `Segoe UI` overrides from `codex-surfaces.css`, `codex-shell.css`, and `codex-theme.css`. Streamlined `SourceBadge` in `apps/desktop/src/aro/live.tsx` to a sleek micro-pill with configurable `size="xs"` (17px height, leading-none, pulse dot) resolving the oversized Live indicator. 39 UI and context tests PASS; 0 typecheck errors.
35. DONE: Desktop UI Tokenization, Full `src/aro/` Typography Standardization & `@ui-sdk` Setup — installed `@ui-sdk/core@0.1.0-beta.9`, `@ui-sdk/react@0.1.0-beta.9` (with `.npmrc` 14-day release-age exclusion) and the project-scoped `vercel-labs/ui` `ui-sdk` skill (`.agents/skills/ui-sdk`). Extended the canonical z-ladder (`--z-pane-overlay`, `--z-floating-widget`, `--z-modal-nested-backdrop`, `--z-modal-nested`) and semantic pane/tab shadow tokens (`--shadow-pane-edge-*`, `--shadow-tab-*`) in `apps/desktop/src/styles.css`, `apps/desktop/src/lib/utils.ts`, and `apps/desktop/DESIGN.md`, reducing both `zArbitrary` and `rawShadows` to 0 across the entire desktop renderer and dropping 9 files from `no-raw-visuals.baseline.json` (every non-`hexLiterals` metric is now 0). Standardized typography and semantic colors across all 6 right-sidebar panels (`review/index.tsx`, `search-section.tsx`, `plan-section.tsx`, `context-section.tsx`, `git-section.tsx`, `fleet-section.tsx`) and all 19 remaining files in `apps/desktop/src/aro/` (0 non-canonical `text-*` / `--aro-text-2xs` / `font-mono` hits remain in `src/aro/`). Verified: 83/83 targeted UI tests PASS, 253/253 full `src/aro/` + design-ratchet tests PASS (35/35 files), scoped ESLint 0 errors/warnings on touched files, 4-tsconfig `typecheck` PASS (exit 0), and production `node apps/desktop/scripts/build.mjs` PASS (exit 0, 47.21s). Uncommitted on `chore/aro-production-repository-cleanup`.
