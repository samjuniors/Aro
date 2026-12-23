# Aro agent handoff

Entry point for a fresh agent. Read repository instructions and PROGRAM.md, then the
active continuation and Next exact work in MASTER-ROADMAP.md. That roadmap owns live
execution status; this file routes context and records the handoff snapshot only.
Do not require the previous chat or restart project intake.

Pending competitor-watch work (draft PRs, branches, patches) is tracked in
`evidence/competitor-watch/patches/INDEX.md`; check it at every session start (START.md step 4b).

## SEC-01 work log (moved)

The dated SEC-01 entries (2026-11-30 to 2026-12-03: Gate A/B, ownership, dotenv, preflight,
installed Windows upgrade BLOCKED procedure, verification commands) now live in `evidence/handoff-history/SEC-01-2026-11-30-to-12-03.md`.
SEC-01 status and the return point are owned by MASTER-ROADMAP.md's Interruption / return
bookmark. Open the log only when your task touches SEC-01.

## Latest: native chat transport (Issue #48) — see evidence/native-chat-transport-2026-11-23.md

## Handoff snapshot - 2026-11-03
- Workspace: E:/Projects/SamjuniorsProducts/Aro.
- Branch: codex/notion-roadmap-continuation; integration target AroMain.
- HEAD: 0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce. Substantial work remains
  uncommitted, including new source/tests/docs. Preserve tracked AND untracked files.
  HEAD alone does not describe the implementation. Inspect git status and scoped diffs;
  do not reset, clean, stash, switch away, commit or recreate this work by assumption.
  context-pack's tag-to-HEAD view is historical; also read git diff -- <relevant path>
  and new untracked files listed by git status. They contain the latest implementation.
- Current phase: P17.1 research/Settings/Capability continuation complete.
- Next at this snapshot: Next exact work item 23, Final milestone presentation & founder release gate decision.
- G0 HOLD: remote account/CI/protection remediation deferred by owner. Historical remote
  observations are dated, not current verification. Safe independent local work can proceed.
- Local milestones H-M1 through H-M6 / F-M1 through F-M5 are fully verified with green test evidence.
  Remote release push remains deferred under G0 HOLD.

## Latest completed slices (read the one relevant to your task)
| Slice | Evidence |
| --- | --- |
| Onboarding cleanup (Codex UI tokens, OpenAI first) | evidence/onboarding-codex-cleanup-2026-11-03.md |
| Auxiliary reasoning inheritance wording audit & fix | evidence/aux-inheritance-audit-2026-11-03.md |
| PR-C progressive disclosure & PR-D provider separation | evidence/pr-c-pr-d-audit-2026-11-03.md |
| PR-D billing copy update & PR-E zero-deprecation audit | evidence/pr-d-pr-e-audit-2026-11-03.md |
| Settings E2E visual smoke matrix (9 journeys, 15 screenshots) | evidence/settings-runtime-smoke-2026-11-03.md |
| Capability gap audit (5 candidates, 189 backend tests) | evidence/capability-gap-audit-2026-11-03.md |
| Cross-surface reconnect & approval acceptance | evidence/cross-surface-acceptance-2026-11-03.md |
| Consolidation & Aro identity sweep (build, types, unit) | evidence/consolidation-identity-audit-2026-11-03.md |
| Typography unification & canonical token migration (25+ views) | apps/desktop/src/aro/ |
| Worktree consolidation & branch integration | AroMain |
| Ratchet baseline shrinkage (14 files dropped) & Windows NSIS installer | apps/desktop/release/Aro-0.0.0-x64-setup.exe |
| Backend runtime resolution rebrand & allowlist alignment | tests/test_managed_runtime_resolution.py (8/8 pass) |
| Windows Desktop E2E integration suite (ambient isolation & 7 core specs) | apps/desktop/e2e/ (13/13 tests pass) |
| Standalone packaging lifecycle & cross-surface recovery E2E | apps/desktop/release/Aro-0.0.0-x64-setup.exe (silent install/uninstall verified; 16/16 E2E pass) |
| Founder Release Authorization & v1.0.0-beta.1 Published | https://github.com/samjuniors/Aro/releases/tag/v1.0.0-beta.1 |
| Overview Panel Typography & Polish Standardization | apps/desktop/src/app/right-sidebar/overview-section.tsx, pinned-summary.tsx (canonical typography, zero ratchet growth, clean typecheck) |
| Production Typography Standardization & Live Badge Streamlining | apps/desktop/src/styles.css, aro/tokens.css, live.tsx (Vercel Geist + Space Grotesk + JetBrains Mono unified stack; 39 tests pass) |
| Desktop UI Tokenization, Full `src/aro/` Typography Standardization & `@ui-sdk` Setup | `@ui-sdk/core`+`@ui-sdk/react` 0.1.0-beta.9 & `ui-sdk` skill; `rawShadows`/`zArbitrary` 0 across desktop (9 files dropped from ratchet); 0 remaining non-canonical typography in `src/aro/` & right-sidebar panels; 253/253 `src/aro/` + 83/83 targeted tests, 4-tsconfig typecheck, and `build.mjs` PASS |

Last slice: 47 UI checks,17 backend checks,2 translation checks,1 real Electron journey,
complete types, scoped lint and final build passed on Windows. These are recorded prior
results, not tests run by the incoming agent. Reverify when code, environment or scope changes.
Decisions: ADR0023, ADR0024, research37 and research38; owner approved their implementations.
Do not reopen those choices or repeat their audits without new evidence or an owner request.

## Focused next-task read map
- apps/desktop/src/app/settings/auxiliary-reasoning-field.tsx and model-settings.tsx:
  current inherit label, draft behavior and assignment request.
- apps/desktop/src/i18n/en.ts: inheritMainEffort; types.ts and locale fallback contract.
- hermes_cli/web_routers/models.py and web_server_config.py: canonical readback,
  omitted/null/value write semantics. ADR0024 is already implemented.
- agent/auxiliary_client.py: _get_auxiliary_task_config, _get_task_extra_body,
  _resolve_task_provider_model, reasoning_config precedence in request construction.
  Read the relevant symbols, not the whole large file. Read agent/AGENTS.md first.
- hermes_constants.py: parse_reasoning_effort / resolve_reasoning_config; inspect
  concrete call sites before claiming any universal auxiliary inheritance policy.
- Relevant tests: model-settings.test.tsx, tests/hermes_cli/test_aux_assignment_reasoning_effort.py,
  and the topical auxiliary reasoning tests. CONTEXT-MAP.md routes other areas.

## Verification and environment
Use scripts/run_tests.sh for Python tests, never bare pytest. A PM-built isolated test
interpreter currently exists at .cache/stt-test-env/Scripts/python.exe; pass it using
HERMES_PYTHON. Older checkout environments referenced a moved User_S path. Do not edit
those launchers or delete environments just to resume. If the current interpreter is
unusable, use project PM to build a fresh isolated output according to AGENTS.md.
Git Bash observed at C:/Users/Sumit/AppData/Local/Programs/Git/bin/bash.exe.

Desktop workspace deps are at repository node_modules. From apps/desktop, affected UI
tests use node ../../node_modules/vitest/vitest.mjs run --project ui <files> --maxWorkers=2.
Full types: npm run typecheck. Source build: node apps/desktop/scripts/build.mjs from root.
Do not edit build inputs while compiling: the freshness guard rejects that artifact.
Electron uses HERMES_DESKTOP_PYTHON pointing at the isolated interpreter, one worker,
retries0 and disposable homes. The existing e2e/model-speed-policy.spec.ts also covers
auxiliary readback/disclosure. Desktop API transport is Electron IPC: browser page.route
does not intercept those calls. Prefer real isolated config/catalog paths.
.cache logs/screenshots are disposable; durable summaries live under evidence/.

## New requests in the middle
Follow PROGRAM.md section18. Before an intervening task, bookmark the current roadmap
return point in MASTER-ROADMAP.md's Interruption / return bookmark. Execute the owner's
latest request within its scope, record evidence/decisions, then restore the return point.
Do not silently delete/reorder roadmap requirements or treat a side request as replacing
the whole program. If the owner explicitly replaces the objective, record that change.

After each completed task report: result, verification/limits, exact next task. Default
to waiting for continue/next, edit or fix as the owner requested. If the owner explicitly
asks for the side task then automatic roadmap continuation, follow that instruction up
to the next applicable gate. Never bypass a formal gate or repeat an answered interview.

## Orbit is supplemental
.orbit/STATE.md mirrors the latest checkpoint; local SQLite may have no active build or
task ledger. NO_BUILD does not mean the repo's completed work is missing. If Orbit is
available, resume once and reconcile it with the roadmap, Git and evidence. If unavailable,
continue from these repository files and report that no Orbit checkpoint was saved.
