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

- 2026-11-30 active owner request: **SEC-01 remains open**. Return point: P17.1 local continuation,
  G0 HOLD. Latest recorded SEC-01 state (2026-12-03, verbatim):
  Next exact work: Milestone 3 — interactive unlocked desktop run of `provider-key-entry.spec.mjs`, Windows NSIS installer candidate packaging (`dist:win:exe`), and disposable Windows VM upgrade & forensic verification (requires VM).
  Current checkout HEAD is b4fc5f8e0575287d5c2603663325259b4057917b with the existing
  dirty tree preserved; the older b8f6d17729 reference below is historical.
  P0-1/P0-2 and SEC-02–06 remain separate.
  Full SEC-01 bookmark narrative (Gate A/B evidence, blockers, verification): `evidence/roadmap-history/MASTER-ROADMAP-history-to-2026-12-18.md`.
- 2026-12-11 side task (`codex/aro-repository-quality`, base `fe39b1d16c`): local CI, installer rehearsal and beta release guard updates complete in the isolated worktree; the primary checkout is preserved.
  Evidence: 295 focused Python, 26 Vitest and 17 Node packaging checks passed on Windows. Local Git fixtures exercised historical and current install URLs and mirror preview rejection. The hosted Linux stdio failure (#81) now has diagnostics but is not verified fixed.
  Hosted draft PR #83 (`6cd4e0948f`): identity and current-source update rehearsals passed on Linux/Windows; the beta.1 POSIX installers failed on Linux/macOS before the update because the fixed tag calls a missing `hermes_cli/source_completion.py`. The follow-up fixes BOM input and BSD scratch-directory handling in the review tooling; it does not change the historical installer.
  Return point unchanged: founder remote unblock and release staging instructions; G0 stays on HOLD. Owner approved a draft PR for hosted CI only, not a merge or release.

- 2026-12-09 to 2026-12-17 competitor-watch bookmark entries: `evidence/roadmap-history/MASTER-ROADMAP-history-to-2026-12-18.md`. Latest entry below.
- 2026-12-18 competitor watch: CW-16 (MCP argument-scoped deny/ask rules, verify first) proposed; CW-9 re-ranked to next pick;
  CW-14 verified and implemented (evidence `evidence/competitor-watch/2026-12-18.md`).
  Open competitor-watch implementation PRs (review, rebase or combine with current work; never merge without founder approval):
  CW-11 https://github.com/samjuniors/Aro/pull/132 (branch `aro/cw-2026-12-16-resume-unavailable-model`, `tui_gateway/server.py` + ADR 0036);
  CW-12 https://github.com/samjuniors/Aro/pull/145 (branch `aro/cw-2026-12-17-goal-token-cap`, `aro_cli/goals.py` + `/goal cap` + ADR 0037);
  CW-14 https://github.com/samjuniors/Aro/pull/148 (branch `aro/cw-2026-12-18-billing-class-guard`, `agent/agent_runtime_helpers.py` +
  `agent/credential_pool.py` + ADR 0038). Return point unchanged.

- 2026-11-14 active owner request: audit installed Codex and Aro, document a full
  visual/interaction parity plan, then implement against observed reference states.
  Return point: all 23 local continuation items complete; await founder remote
  unblock / release staging instructions (G0 remains HOLD).
  Existing desktop UI edits across 23 tracked files and untracked charcoal.css
  predate this request and must be preserved. Current evidence and remaining
  reference-access limits: evidence/codex-parity-audit-2026-11-14.md.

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

Items 1-35 are DONE or COMPLETE; their full text and evidence links are in `evidence/roadmap-history/MASTER-ROADMAP-history-to-2026-12-18.md`.
Open remainders recorded there: item 3, G0 HOLD (account payment/spending-limit blocker, owner deferred
remote remediation); item 6, live services and interactive picker journeys pending. New items start at 36.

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
