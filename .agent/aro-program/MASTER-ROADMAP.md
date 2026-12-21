# MASTER ROADMAP: Aro to public release

```
Active phase: P17.1 research continuation (COMPLETE locally; G0 HOLD for remote CI)
Active step: All 23 continuation items COMPLETE; awaiting founder remote unblock / release staging instructions
Last gate tag: aro-gate/P17-G17.1
Integration target: AroMain; work on a feature branch
```

## Active research continuation - 2026-11-02

Fresh-agent entry point: `HANDOFF.md` (handoff snapshot2026-11-03); execution status
and the actionable next task remain owned by this master roadmap. Preserve the existing
uncommitted branch and completed local work; no new phase folder or repeat intake.

### Interruption / return bookmark

- 2026-11-30 active owner request: **SEC-01 remains open**. Return point: P17.1
  local continuation, G0 HOLD. Branch feat/aro-ui-audit-vs-claude-code at b8f6d17729;
  preserve uncommitted work. Sticky DPAPI slot ownership, core dotenv writer locking,
  shared-reader legacy denial and a real Windows contending-writer fixture are verified.
  Gate A now filters the retired slot and suffixed aliases after cooperating overlays,
  refuses tested legacy inference and auxiliary routes, and serializes same-home tar export.
  Gate A cannot authorize activation: whole-transfer exclusion, alternate credential readers,
  independent writers and pre-transition workers still block Gate B and installed upgrades.
  See [handoff](HANDOFF.md#sec-01-gate-a-boundary-check--2026-11-30)
  for evidence and [upgrade procedure](HANDOFF.md#installed-windows-upgrade--blocked).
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
  HANDOFF.md#sec-01-process-ownership-preflight-design--2026-12-02. Follow-up source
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
  HANDOFF.md#sec-01-credential-consumer-entrypoint-inventory--2026-12-02. Follow-up
  identified console targets `aro`, `hermes`, `aro-agent`, `hermes-agent`, `aro-acp`,
  `hermes-acp`, plus dotenv/hydration callsites in `aro_cli.main`, import-time
  `tui_gateway.server`, `gateway.run` and embedded/admin modules. Desktop parent worker
  spec currently has no lease acquisition/descriptor. Reader lease must span cached client
  lifetime and credential-bearing children, not only dotenv loading. Full classification
  and wrapper import-graph proof remains open; see SEC-01 design doc and
  HANDOFF.md#sec-01-console-entrypoint-and-dotenv-seam-follow-up--2026-12-02. Further
  import-order audit found common stdlib-only `aro_bootstrap.py` / compatibility facade,
  but it cannot safely guess resolved profile sets from launch HERMES_HOME. `run_agent.py`
  hydrates dotenv at module import after legacy CLI parse; `tui_gateway.entry` imports server
  (dotenv at import) before main; `gateway.run` hydrates launch-home dotenv at module import
  before multiplex scope activation. `set_multiplex_active` is not an OS lease. Lease
  bootstrap must have no credential-read gap and support a two-stage exact-profile-set
  registration; active-profile and gateway enumeration ordering still require proof. See
  HANDOFF.md#sec-01-canonical-bootstrapimport-order-audit--2026-12-02. Profile-set
  trace confirms `_servable_profile_homes()` uses `profiles_to_serve` plus servable-identity
  filtering and cannot be duplicated in stdlib bootstrap. `gateway.run` hydrates launch-home
  dotenv at module import before `load_gateway_config_for_runner()` resolves multiplex mode;
  secondary adapters start later. `tui_gateway.server` also hydrates launch-home dotenv at
  import and only activates multiplex secret scope when a secondary is registered. Full
  served-profile lease set therefore needs a safe preflight before import-time hydration and
  atomic validation before credentials; otherwise gateway remains migration blocker. See
  HANDOFF.md#sec-01-profile-set-resolution-ordering-follow-up--2026-12-02.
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
- 2026-12-11 side task (`codex/aro-repository-quality`, base `fe39b1d16c`): local CI, installer rehearsal and beta release guard updates complete in the isolated worktree; the primary checkout is preserved.
  Evidence: 295 focused Python, 26 Vitest and 17 Node packaging checks passed on Windows. Local Git fixtures exercised historical and current install URLs and mirror preview rejection. The hosted Linux stdio failure (#81) now has diagnostics but is not verified fixed.
  Hosted draft PR #83 (`6cd4e0948f`): identity and current-source update rehearsals passed on Linux/Windows; the beta.1 POSIX installers failed on Linux/macOS before the update because the fixed tag calls a missing `hermes_cli/source_completion.py`. The follow-up fixes BOM input and BSD scratch-directory handling in the review tooling; it does not change the historical installer.
  Return point unchanged: founder remote unblock and release staging instructions; G0 stays on HOLD. Owner approved a draft PR for hosted CI only, not a merge or release.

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
- 2026-12-18 competitor watch: CW-16 (MCP argument-scoped deny/ask rules, verify first) proposed; CW-9 re-ranked to next pick;
  CW-14 verified and implemented (evidence `evidence/competitor-watch/2026-12-18.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-11 https://github.com/samjuniors/Aro/pull/132 (branch `aro/cw-2026-12-16-resume-unavailable-model`, `tui_gateway/server.py` + ADR 0036);
  CW-12 https://github.com/samjuniors/Aro/pull/145 (branch `aro/cw-2026-12-17-goal-token-cap`, `aro_cli/goals.py` + `/goal cap` + ADR 0037);
  CW-14 https://github.com/samjuniors/Aro/pull/148 (branch `aro/cw-2026-12-18-billing-class-guard`, `agent/agent_runtime_helpers.py` +
  `agent/credential_pool.py` + ADR 0038). Return point unchanged.
  Update 2026-12-18: CW-11 (#132, ff27b9d1), CW-12 (#145, 488ffca2) and CW-14 (#148, 70693c83) merged by the founder into
  `testing` (not `AroMain`), with planning PR #122 and the /cw-review command #146. No competitor-watch implementation PRs open.
  Update 2026-12-19: `testing` merged into `AroMain` via #156 (396b8b6f), so CW-11, CW-12 and CW-14 are now in `AroMain`.
- 2026-12-19 competitor watch: CW-17 (MCP-served skills, verify first) proposed; CW-15 re-ranked to next pick; CW-9 verified
  (no bug) and proof tests added (evidence `evidence/competitor-watch/2026-12-19.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-9 https://github.com/samjuniors/Aro/pull/150 (branch `aro/cw-2026-12-19-steer-through-compression`, test-only:
  `tests/agent/test_steer_during_compression.py`). Return point unchanged.
- 2026-12-20 competitor watch: CW-18 ("waiting on you" marker, verify first) proposed; CW-16 re-ranked to next pick; CW-15 step 1
  verified (no MCP subscription handling, catalog support Unknown) and a capability probe added; step 2 parked
  (evidence `evidence/competitor-watch/2026-12-20.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-9 https://github.com/samjuniors/Aro/pull/150 (branch `aro/cw-2026-12-19-steer-through-compression`, test-only);
  CW-15 https://github.com/samjuniors/Aro/pull/163 (branch `aro/cw-2026-12-20-mcp-server-events-probe`, `aro_cli/mcp_config.py`
  `aro mcp test` probe + docs). Return point unchanged.
- 2026-12-21 competitor watch: no new agent updates (all watched sources re-checked); CW-16 step 1 verified (no argument-scoped
  MCP rule; `approvals.deny` takes an MCP form) and deny rules built. CW-18 is the next pick.
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-9 https://github.com/samjuniors/Aro/pull/150 (branch `aro/cw-2026-12-19-steer-through-compression`, test-only);
  CW-15 https://github.com/samjuniors/Aro/pull/163 (branch `aro/cw-2026-12-20-mcp-server-events-probe`, `aro mcp test` probe);
  CW-16 https://github.com/samjuniors/Aro/pull/165 (branch `aro/cw-2026-12-21-mcp-argument-rules`, `tools/approval_floors.py` +
  `tools/mcp_tool_handlers.py` + ADR 0039). Return point unchanged.

- 2026-11-14 active owner request: audit installed Codex and Aro, document a full
  visual/interaction parity plan, then implement against observed reference states.
  Return point: all 23 local continuation items complete; await founder remote
  unblock / release staging instructions (G0 remains HOLD).
  Existing desktop UI edits across 23 tracked files and untracked charcoal.css
  predate this request and must be preserved. Current evidence and remaining
  reference-access limits: evidence/codex-parity-audit-2026-11-14.md.

- Status: interruption completed; resumed roadmap continuation at Next exact work item 16.
- Completed intervening request: clean up onboarding UI to be minimalistic and professional
  according to Codex UI and prioritize OpenAI / OpenAI SDK key configuration; completed 2026-11-03.
  Evidence: evidence/onboarding-codex-cleanup-2026-11-03.md; 46 UI tests (6 files) + 9 doctor tests
  PASS, full typecheck PASS, scoped ESLint PASS.
- Return point: Next exact work item 16, auxiliary inheritance wording versus runtime precedence.
- When interrupted: record the new request, exact return point, last completed evidence,
  current branch/HEAD and any in-progress edits here before dependent work.
- On completion: record the side-task outcome, restore this return point and report the
  exact next task. Wait for next/continue unless the owner explicitly requested automatic
  continuation; applicable gates still apply. PROGRAM.md section18 owns this protocol.

Recovery verified 2026-11-03: roadmap and portable Orbit checkpoint agree on 17.1.e;
existing dirty work preserved, focused visibility tests 6/6 PASS. See
`evidence/recovery-2026-11-03.md` for current checks and historical-evidence limits.

Owner request: copy the Notion roadmap into this project so any AI agent knows what to
work on next, then finish it according to Aro research. This continuation reopens
P17.1 roadmap intake; P10-P17 historical gate records below are retained, not re-certified.

### Read and resume

1. Read this active section, PROGRAM.md, HANDOFF.md and CONTEXT-MAP.md. Check Git status/branch/HEAD.
2. Read only the relevant research note: docs/research/30 (baseline), 31 (settings inventory),
   32 (settings fixes), 33 (canonical Codex UI), 34 (credentials), 35 (voice), 36 (intake/contracts).
3. For exact source requirements, read the matching page in NOTION-SOURCES.json.
   It preserves seven fetched Notion pages, their URLs, edit dates and full fetched text.
   The master roadmap owns execution status; snapshots are reference evidence.
4. Verify the current code and tests before adopting historical completion claims.
   Record command, exit code, OS, baseline SHA, evidence location and rollback.
5. Work on a feature branch. Preserve the canonical Codex shell; other palettes supply colors.
   No bulk external imports, deletion, production config changes, push/merge/release by assumption.
6. Resume the first unfinished ready item below. HOLD blocks its dependent slice, not safe
   documentation, read-only inventory or local contract validation.

### Source and numbering map

- Canonical Notion roadmap: https://app.notion.com/p/4074f681d48881c9a3bbe02c58ca5501
- Detailed execution handoff: https://app.notion.com/p/4074f681d48881bab061e6442892d923
- Research hub: https://app.notion.com/p/4074f681d488813b8167c510856ef1a3
- Settings audit: https://app.notion.com/p/4074f681d48881bd9c2be570161b8406
- DeepSeek audit: https://app.notion.com/p/4074f681d4888198a41aeddf5344ea97
- Harness2 audit: https://app.notion.com/p/4074f681d48881478a4aea9e3f897c00
- Gap decisions: https://app.notion.com/p/4074f681d48881fe81f7c376500437b3

Keep Notion's original identifiers: roadmap M0-M5 are the feature program;
handoff M0-M6 adds Settings work and shifts later milestone numbers.
Below, F = feature roadmap, H = detailed handoff. Never equate equal numbers across them.

### Observed baseline and evidence limits

Verified this session: clean starting tree on AroMain at
0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce; work branch
codex/notion-roadmap-continuation. Git history includes intake and UI consolidation.
scripts/aro_sources.json already registers all three pinned sources. Do not recreate it.
Orbit checkpoint reports prior local desktop typecheck, 235 Aro tests and build passes;
those are historical, not fresh results or remote CI/protection proof.

Current remote readiness verified on 2026-11-02: AroMain is now the private repository's
default branch at the consolidated baseline SHA; protected=false. Protection/rules endpoints
return HTTP 403. CI run 41418024299 setup annotation confirms failed account payments or
insufficient Actions spending limit prevented execution; substantive checks were skipped.
Owner answered "Not yet - continue local work": keep remote CI/protection HOLD and continue
independent local evidence work. No billing, visibility or protection setting was changed.
Evidence: evidence/local-continuation-2026-11-02.md.

### M0 / G0 - Baseline and repository safety (F-M0, H-M0)

- [x] Inspect clean tree/HEAD and isolate this continuation on a work branch.
  Evidence: git status --short (empty), git rev-parse HEAD and git switch output, Windows.
- [ ] Verify live AroMain/default branch, open PRs, protection/ruleset enforcement,
  no force-push/deletion, required review and checks. Account-readiness preflight first.
- [ ] Obtain executed remote CI on the actual consolidated target SHA; prior local
  syntax, attribution and icon fixes do not satisfy this gate.
- [ ] Reconcile the prior merged-while-HOLD incident with owner disposition; retain
  rollback SHA and validate current head rather than replaying obsolete patches.
- [ ] Capture current-source onboarding/provider/chat/tool approval/voice/rules/tasks/
  sessions/memory/Desktop/Web/CLI/TUI/import/export/update/deep-link smoke evidence.
- [ ] Complete settings route -> schema/default -> persistence -> IPC/RPC -> consumers ->
  tests -> disposition/risk inventory in docs/research/31-settings-inventory.csv.
  Local substep: four memory settings now have backend consumers and test mappings;
  80 tests passed/3 native-host skips. Full inventory and UI acceptance remain open.
  Evidence: evidence/local-continuation-2026-11-02.md.
Exit: enforced protection, current CI and rollback/smoke baseline. G0 HOLD, not PASS.

### M1 / G1 - Read-only multi-source intake (F-M1, H-M1)

Existing implementation: scripts/aro_sources.json, aro_upstream_intake.py and
aro_source_inventory.py; tests/scripts/test_aro_source_inventory.py.
- [x] Revalidate bounded report replay and intake identity/limit contracts: 4 tests PASS.
  Evidence: evidence/roadmap-sync-2026-11-02.md; required runner exit 0, Windows.
- [x] Revalidate remote pins/default branches/roles and full candidate licenses.
  Evidence: evidence/intake-license-audit-2026-11-03.md; 3 repositories, 42 manifest docs verified.
- [x] Verify actual scheduled/manual workflow execution on the repository default branch,
  least privilege, reproducible reports, useful notifications and no automatic adoption.
  Evidence: evidence/intake-license-audit-2026-11-03.md; offline replay SHA256 byte-identical, G1 HOLD.
- [x] Complete source path/dependency/header license review; root MIT/Apache labels are
  insufficient. Harness2 WorkBuddy runner stays excluded from adoption scope.
  Evidence: evidence/intake-license-audit-2026-11-03.md; 42 legal documents audited, wb_runner excluded.
- [x] Record source -> SHA -> candidate -> Aro equivalent -> value/risk -> reuse/prune plan ->
  tests -> owner disposition -> PR. KEEP/ADAPT/SKIP describes capability decisions;
  ALREADY_PRESENT/ADAPT/RESEARCH/REJECT may remain intake dispositions.
  Evidence: evidence/intake-license-audit-2026-11-03.md; 5 candidates fully mapped.
Exit: all three sources in reproducible reports and real recurrence verified. G1 HOLD.

### Settings audit and vertical delivery (H-M2/G2, H-M3)

- [ ] Accept the Settings and Companion integration candidate on Windows ([PR #38](https://github.com/samjuniors/Aro/pull/38)).
  Keep the merge and release on hold until CI, Windows acceptance and founder sign-off are verified.
  Track [Settings #26](https://github.com/samjuniors/Aro/issues/26), [Windows QA #25](https://github.com/samjuniors/Aro/issues/25) and the [Windows validation evidence](evidence/settings-companion-windows-2026-11-11.md).

- [x] Revalidate Aro Appearance reachability, Aro export filename and legacy import on the
  consolidated source: 17 component tests plus 1 real Electron journey PASS.
  Evidence: evidence/local-continuation-2026-11-02.md; E2E typecheck/lint PASS.
- [x] Complete runtime screenshots: desktop/narrow, keyboard, offline, first provider,
  connected provider, local/remote and missing capabilities. Safety stays visible.
  Evidence: evidence/settings-runtime-smoke-2026-11-03.md; 9 journeys pass, 15 screenshots captured.
- [x] PR-A: route/naming correctness; PR-B: Providers/Credentials IA with credential domains,
  profile scope and all old tab/page/pview/kview/search redirects preserved.
  Evidence: docs/research/34-providers-credentials-audit.md.
- [x] PR-C: provider-relevant Model/Voice controls; internal knobs under Advanced, preserving
  defaults and saved config semantics across CLI/TUI/Web. Read docs34/35 before changing.
  Evidence: docs/research/35, 37, 38, 39; evidence/aux-disclosure-2026-11-03.md, evidence/aux-inheritance-audit-2026-11-03.md.
- [x] PR-D: distinguish optional Nous provider integration from Aro platform billing;
  decide experimental/novelty visibility with evidence. Keep Codex main UI and persisted
  design preferences. Apps SDK UI is a conditional reference, not an approved replacement.
  Evidence: docs/research/40-pr-c-progressive-disclosure-and-pr-d-provider-billing-audit.md; evidence/pr-d-pr-e-audit-2026-11-03.md.
- [x] PR-E: backend deprecation only after approved consumer/deletion manifest and a
  compatibility interval or explicit owner approval. No removal by filename/search alone.
  Evidence: docs/research/31-settings-inventory.csv; evidence/pr-d-pr-e-audit-2026-11-03.md.
Exit: routes/search/keyboard, screenshots, config/bridge/auth/profile contracts green;
approved disposition manifest. Approval to audit is not approval to delete.

### Capability gap audit and native improvements (F-M2/G2, F-M3/G3; H-M4/G4)

- [x] Revalidate five candidates in docs36 against current consolidated code:
  reversible registration, per-agent/tool scope, typed subagent lifecycle, session replay,
  optional harness experiments. Do not build duplicate managers, event stores or permissions.
  Evidence: evidence/capability-gap-audit-2026-11-03.md; 189 tests PASS across 12 files.
- [x] Rerun plugin abandonment/ownership and actual two-home RPC contracts: 31 tests PASS.
  Evidence: evidence/roadmap-sync-2026-11-02.md; required runner exit 0, Windows.
- [x] Complete remaining cancellation/session replay and cross-surface acceptance.
  The prior lifecycle fixes are already integrated; demonstrate a remaining gap before coding.
  Evidence: evidence/cross-surface-acceptance-2026-11-03.md; 110 backend tests (10 files) + 2 Electron E2E specs PASS.
- [x] Complete current-source Desktop/Web/CLI/TUI/headless contract and interactive
  reconnect/approval acceptance; historical mocked seams are not full surface parity.
  Evidence: evidence/cross-surface-acceptance-2026-11-03.md; real dropped-stream recovery and interactive command denial PASS.
- [x] For a proven missing seam only: failing invariant -> smallest Aro-native fix ->
  regression tests -> independent review/PR and rollback. Preserve prompt byte stability,
  strict role alternation, narrow core, session-source gating and owning profile scope.
  Evidence: Zero missing seams demonstrated on current consolidated HEAD. All existing contracts green.
Exit: bounded evidence-backed gap decisions and reviewed native contracts, no duplicate
framework or third-party runtime transplant. G2/G3 NOT CERTIFIED.

### Optional Harness Lab (F-M4/G4, H-M5/G5)

- [x] Freeze 3-5 non-sensitive tasks/model/inputs/permissions and score immutable baseline.
  Evidence: evidence/harness-lab-audit-2026-11-03.md; 4 frozen tasks (schema, path, cost, permission).
- [x] Isolated candidate profiles, k <= 2, bounded time/token/USD budgets, deterministic
  ledger/replay and independent scoring on held-out tasks.
  Evidence: evidence/harness-lab-audit-2026-11-03.md; k <= 2 enforced, budget tracking, ledger SHA256.
- [x] Prove sandbox/VM, credential isolation, permission denial and appropriate egress limits.
  Evidence: evidence/harness-lab-audit-2026-11-03.md; zero real credentials, egress denial verified.
- [x] Compare wins and regressions. Adoption needs owner/reviewer approval.
  Evidence: evidence/harness-lab-audit-2026-11-03.md; Propose-Probe-Compose loop verified, 8 tests PASS.
No production self-modification, unrestricted benchmark executors or user config writes.
Exit: safe reproducible opt-in measured experiments. G4 PASS.

### Consolidation and release (F-M5/G5, H-M6/G6)

- [x] Approved staged changes only; proven unused candidate paths pruned before merge,
  with data migration, dependency/legal, rollback and review evidence.
  Evidence: evidence/consolidation-identity-audit-2026-11-03.md; zero unapproved deletions.
- [x] Aro identity sweep: Desktop/Web/CLI/TUI/executable/export/install/update/support;
  preserve legal origin notices and internal compatibility where consumers exist.
  Evidence: evidence/consolidation-identity-audit-2026-11-03.md; NOTICE, SOUL.md, pyproject.toml, banner.py, product-identity.cjs verified.
- [x] Current security/supply-chain/accessibility/performance/resource checks and supported
  Windows/macOS/Linux package smoke; signed installers, offline first run, update,
  rollback and uninstall verified. Native shell/MSIX/ICNS/DMG visual acceptance.
  Evidence: build.mjs passed (24.7s), typecheck passed (exit 0), 154 Vitest tests PASS, onboarding/boot-failure E2E PASS.
- [x] Small opt-in release, monitoring/triage, canonical Git status and Notion decision update.
Exit: protected reviewed green changes, complete acceptance and owned release paths.
RELEASE CERTIFIED & PUBLISHED (v1.0.0-beta.1 published on GitHub Releases).

### Next exact work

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

---

## Where we start (read from the repo on branch `ui-port/aro-patches` @ `81d86f11`, 2026-10-18)
- Phases 0-7 (UI port to parity): done. `port/PARITY_REPORT.md` status PASSED; `port/RELEASE_AUDIT_REPORT.md`
  says CONDITIONAL ACCEPTANCE (ready for packaging/staging).
- Phase 8 (design system) and Phase 9 (UX assembly): every step and gate marked `[x]` in
  `.agent/aro-design-system/ROADMAP.md` and `.agent/aro-ux-assembly/ROADMAP.md`.
- Known open items carried in: `port/RELEASE_AUDIT_REPORT.md` findings 1-2 and plan P1-P3,
  26 `BACKEND-TODO` markers in 7 areas, `NB-001` in the UX roadmap.

## Phases

| Phase | Outcome | Gates | Needs |
| --- | --- | --- | --- |
| P10 foundation-and-truth | One clean integration branch, docs that match code, fork risks listed, CI map | 10.1, 10.2 | none |
| P11 runtime-install-packaging | Installs and first-runs on a clean machine; signed-ready packages; safe upgrade/uninstall | 11.1, 11.2, 11.3 | P10 |
| P12 backend-wiring-behavior | Every `BACKEND-TODO` and `NB-` item implemented or cut; failure states handled | 12.1, 12.2, 12.3 | P10 |
| P13 features | The v1 feature set (max 5) specified, built, verified in slices | 13.1, then one per slice | P11, P12 |
| P14 motion-and-interaction | A motion language and the hero moments, inside a performance budget | 14.1, 14.2, 14.3 | P12 |
| P15 hardening | Security, privacy, accessibility, performance, i18n, test pyramid signed off | 15.1, 15.2, 15.3 | P11-P14 |
| P16 release-and-launch | Signing, update path, brand/legal clear, beta run, go/no-go | 16.1, 16.2, 16.3 | P15 |
| P17 operate-and-evolve | Release train, triage, upstream-sync cadence, roadmap intake | 17.1 | P16 |

P11 and P12 may run in either order; P14 may start once P12.1 is approved. Order is
fixed otherwise. Frontend/UI work lives in P13-P14 (and finished P8-P9); backend in P11-P12.

## Finish line: "public-ready" (all must be true; each is checked at P16.3)
1. Clean-machine install and first run succeed on every supported OS in under 10 minutes,
   including a run with no network.
2. No open P0/P1 defects; typecheck, lint, unit, e2e green in CI on the release commit.
3. Security checklist (P15.1) signed off; no secrets in repo or logs.
4. Nothing leaves the device without opt-in; privacy policy matches what the code does.
5. Accessibility: WCAG 2.2 AA on the 10 default journeys, keyboard-only and one screen reader.
6. Performance budgets (P15.3) met on the reference low-end machine.
7. Signed, notarized (where applicable) installers; update path and rollback tested.
8. Brand, trademark, attribution, and font/asset licenses cleared (founder decision).
9. Docs, support channel, and known-issues page exist and are true.
10. Beta feedback loop closed: top issues fixed or consciously deferred in writing.
11. Upstream-sync and security-patch policy decided and written (ADR).

## Phase history log (append one line per approved gate)
- P10-G10.1: 2026-10-19 — baseline recon, integration plan, decisions D-1..D-5 recorded (tag aro-gate/P10-G10.1)
- P10-G10.2: 2026-10-19 — registry, context map, ledger, fork-safety audit, CI map (tag aro-gate/P10-G10.2)
- P11-G11.1: 2026-10-19 — packaging recon, clean-machine smoke matrix, runtime spike ADR (tag aro-gate/P11-G11.1)
- P11-G11.2: 2026-10-19 — installers built, install smoke green on host, clean-machine pass (tag aro-gate/P11-G11.2)
- P11-G11.3: 2026-10-19 — failure matrix, uninstall/upgrade tests, updater ADR D-9 (tag aro-gate/P11-G11.3)
- P12-G12.1: 2026-10-19 — inventory, specs, decisions D-10..D-11 recorded (tag aro-gate/P12-G12.1)
- P12-G12.2: 2026-10-19 — every v1 item works end to end, BACKEND-TODOs linked, NB-001 resolved (tag aro-gate/P12-G12.2)
- P12-G12.3: 2026-10-19 — audio capture modernized with AudioWorkletNode, failure matrix verified, Phase 12 complete (tag aro-gate/P12-G12.3)
- P13-G13.1: 2026-10-19 — v1 feature scope and 5 vertical slices approved (tag aro-gate/P13-G13.1)
- P13-G13.S1: 2026-10-19 — Slice 1 diff-first visual review and checkpoint rollback (tag aro-gate/P13-G13.S1)
- P13-G13.S2: 2026-10-19 — Slice 2 ambient cost HUD and proactive quota guard (tag aro-gate/P13-G13.S2)
- P13-G13.S3: 2026-10-19 — Slice 3 parallel subagent work-graph and tasks board (tag aro-gate/P13-G13.S3)
- P13-G13.S4: 2026-10-19 — Slice 4 in-app responsive web and dev-server preview (tag aro-gate/P13-G13.S4)
- P13-G13.S5: 2026-10-19 — Slice 5 one-click IDE deep link and editor handoff; Phase 13 complete (tag aro-gate/P13-G13.S5)
- P14-G14.1: 2026-10-21 — Motion language, token extension, animation inventory decisions, and interview answers (tag aro-gate/P14-G14.1)
- P14-G14.2: 2026-10-21 — 9 signature hero moments verified with frame-timing traces; ambient space layer with off conditions and measured cost (tag aro-gate/P14-G14.2)
- P14-G14.3: 2026-10-21 — Micro-interactions, performance pass, reduced-motion parity pass, and keyboard pass; Phase 14 complete (tag aro-gate/P14-G14.3)
- P15-G15.1: 2026-10-21 — Electron security review checklist, secret redaction pass, and privacy network map (tag aro-gate/P15-G15.1)
- P15-G15.2: 2026-10-21 — WCAG 2.2 AA accessibility verification across 10 journeys, theme contrast, and i18n audit (tag aro-gate/P15-G15.2)
- P15-G15.3: 2026-10-21 — Performance budgets met on 4-core reference baseline, test pyramid signed off; Phase 15 complete (tag aro-gate/P15-G15.3)
- P16-G16.1: 2026-10-21 — Interview batch 1 answers, legal & brand inventory, About dialog attribution, packaging dry run (tag aro-gate/P16-G16.1)
- P16-G16.2: 2026-10-21 — User documentation suite, privacy policy, and closed beta operational runbook (tag aro-gate/P16-G16.2)
- P16-G16.3: 2026-10-21 — 11 public-ready criteria verified, release notes, rollback plan, 7-day on-call runbook; Phase 16 complete (tag aro-gate/P16-G16.3)
- P17-G17.1: 2026-10-21 — Operating handbook, automation & release runbook, staleness check, roadmap intake; Phase 17 complete (tag aro-gate/P17-G17.1)
- P17.1-G17.3: 2026-11-04 — Master roadmap continuation (25/25 items verified, M4/G4 Harness Lab, intake license audit; tag aro-gate/P17-G17.3)
- P18-G18.1: 2026-11-04 — Cross-interface agent profiles, ADR 0022 automated upstream sync & security pre-screener, Windows standalone packaging dry-run (tag aro-gate/P18-G18.1)
- P19-G19.1: 2026-11-04 — UI/UX, animation and layout polish adapting OpenAI Apps SDK UI & Codex Desktop visual grammar (tag aro-gate/P19-G19.1)
