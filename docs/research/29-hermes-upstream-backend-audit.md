# 29 — Hermes upstream backend audit (Aro integration)

**Date:** 2026-10-28
**Status:** IN PROGRESS — read-only audit completed; upstream code import NOT STARTED
**Integration branch:** `integration/hermes-backend-2026-10-28` (based on `AroMain`)
**Target:** `AroMain`, not `main` until separately approved

## Approved integration boundary (owner decision: Option A)

- **PROTECT:** existing Aro Desktop / Web UI, custom Workbench, Aro naming, Aro-owned bridge, user data and migrations.
- **EXCLUDE FROM INCOMING HERMES PATCH:** upstream `apps/desktop`, `web`, `website`, and other incoming UI/assets by default. Aro's existing UI remains in its repository.
- **EVALUATE:** relevant changes to `agent/`, `tools/`, `providers/`, `gateway/`, `hermes_cli/`, `hermes_state*.py`, `cron/`, `plugins/`, `skills/`, `mcp_serve.py`, `pm/`, and corresponding tests.
- Do not remove `ui-tui/` or `tui_gateway/` without separately verifying their value for CLI/headless agents and their runtime dependencies.
- Do not delete user files or Aro-specific implementations as a side effect of import.

## Verified source revisions

| Source | Revision |
| --- | --- |
| `samjuniors/Aro` `main` | `911f795d08d43a85d060cc213fbe4888ac4bcc88` |
| `samjuniors/Aro` `AroMain` | `6bad47766472956d710a7c2b2a5c44bcbf9c723b` |
| `NousResearch/hermes-agent` `main` | `b3c2c35e914ac0fe4850062f87e2e744bc4a4a53` |

These are snapshots, not a claim of a successful upstream merge.

## Git tree audit (blob-SHA comparison, no runtime tests)

- `AroMain`: **17,656** tracked blobs; Hermes upstream: **21,762** tracked blobs.
- In `agent/`: 50 identical paths, 267 changed shared paths, 89 upstream-only paths.
- In `tools/`: 49 identical paths, 279 changed shared paths, 42 upstream-only paths, 21 Aro-only paths.
- In `gateway/`: 33 identical, 126 changed, 184 upstream-only, 20 Aro-only.
- In `hermes_cli/`: 167 identical, 462 changed, 182 upstream-only, 11 Aro-only.
- For root-level `hermes_state*.py`: 1 identical, 30 changed, 31 upstream-only.
- `aro_bridge/`: 3 Aro-only tracked files; upstream does not contain this Aro-specific bridge.
- `apps/desktop/`: 1,237 shared files differ from upstream; 228 Aro-only and 976 upstream-only, reinforcing the exclusion of upstream GUI changes.

These are **source-diff measurements**, not a claim that all upstream changes are needed. They do not establish safe deletion candidates on their own.

## Existing Aro branch situation

- PR [#12](https://github.com/samjuniors/Aro/pull/12): `AroMain` → `main`, open, **582** changed files; **455** under `apps/`, **65** under `.agent/`, **50** under `docs/`.
- Existing `AroMain` → `main` check gate is failing. No merge has been performed.
- Failing CI categories (observed in the 2026-10-24 GitHub Actions runs):
  - Ruff: unterminated triple-quoted string in `tests/pm/test_held_entry_windows_live.py` near line 8.
  - Windows footguns: `apps/desktop/.eslint-ci-fixes.json` has an absolute Windows path rejected by the literal-`/tmp` check.
  - Icon freshness: generated icon assets differ from committed assets (reported 90 files).
  - Attribution: contributor mapping check reports unmapped contributor emails.

These findings belong to existing baseline CI and must be classified before blaming upstream changes. Do not loosen CI or remove protections to hide failures.

## Existing policy and required reconciliation

`docs/adr/0003-upstream-sync-policy.md` and `docs/adr/0021-upstream-security-sync-routine.md` currently authorize **security-only cherry-picks**, not routine wholesale Hermes merges. The current user request is for a **one-time broader backend evaluation**. Keep the existing ADRs intact pending an explicit scope/change decision; do not interpret this work as revoking future security-sync policy.

## Milestone gates

1. **M0/G0 — HOLD:** preserve Aro UI (approved); triage baseline CI; confirm single exceptional upstream backend sync scope and inherited Aro compatibility.
2. **M1/G1 — NOT RUN:** fetch full Hermes Git history into a trusted coding workspace; use a pinned upstream SHA, compute merge-base and path-level conflict report; stage code only after scope acceptance.
3. **M2/G2 — IN PROGRESS (inventory only):** dependency and runtime import graph, classify KEEP/ADAPT/OPTIONAL/EXCLUDE/ARCHIVE. No files approved for deletion.
4. **M3/G3 — NOT RUN:** prepare selectively ported backend changes with preservation tests; incoming Hermes UI excluded.
5. **M4/G4 — NOT RUN:** tests: Python compile/ruff, backend unit+integration, storage/migration, agent tools, permissions, providers, MCP, CLI, gateway, plugin registry, Aro Desktop/Web contract regression.
6. **M5/G5 — NOT RUN:** review complete diff, obtain merge approval, merge into `AroMain`, re-run checks; update `main` only after a separate decision.

## Preservation and rollback rules

- Never execute `git merge -X theirs`, wholesale copying, forced ref updates, or destructive cleanup against `AroMain`.
- Prefer bounded reviewed upstream patches; every port must record original upstream commit and justification.
- Preserve Aro-specific `aro_bridge/`, migrations, Aro CLI branding and UX contracts.
- Treat every removal as a proposed manifest row with evidence, import/dependency review and owner approval; archive or supersede documentation instead of deleting first.
- No code import, branch merge, UI removal or CI pass is claimed by this report.

## Next authorized step

Inspect pinned upstream backend deltas, determine patches that warrant adaptation, triage baseline CI on an isolated branch, and present a reviewed candidate patch list before integration.
