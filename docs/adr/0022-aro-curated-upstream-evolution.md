# ADR 0022 — Aro-owned curated upstream evolution

**Status:** Accepted as product direction by owner on 2026-10-28; implementation gates NOT PASSED  
**Project:** Aro only, canonical destination `AroMain`  
**Supersedes:** ADR 0003's *security-only scope restriction*; continues ADR 0021's security review and provenance safeguards.

## Context

Aro began from the open-source Hermes Agent foundation but is being developed as an **independent agent product**. Hermes is one continuing source of useful fixes, architectural patterns, features and backend capabilities. Aro must not ship as an uncurated Hermes clone; the existing Aro Desktop/Web experience, CLI identity, bridges and data must survive upgrades.

The owner explicitly chose **Option A**: preserve Aro frontend apps, avoid incoming Hermes frontend rewrites, but still inspect backend improvements originating in Desktop, Web, CLI or TUI code.

## Decision

1. **Watch external upstream:** automatically discover new commits/releases on `NousResearch/hermes-agent:main` and generate read-only candidate reports against the latest `AroMain`; pin every imported upstream SHA. GitHub workflows running on a schedule are bound to the default branch (currently `main`), so actual recurring automation requires a separately installed trusted default-branch workflow.
2. **Select, do not mirror:** each upstream change is an *optional candidate*, not an obligation or approval. Evaluate security impact, user value, duplication, maintenance burden, licenses, integration complexity and Aro compatibility. `AroMain` never tracks the upstream HEAD automatically.
3. **Review all origin surfaces:** assess backend/service improvements even if source patches live in upstream `apps/desktop`, `web`, `ui-tui`, `tui_gateway` or `hermes_cli`. Do **not** import upstream renderer/UI designs or overwrite Aro's frontend.
4. **Isolated staging from AroMain:** work on a disposable branch based on an exact `AroMain` SHA. Fetch Hermes separately, import or adapt selected functions only, retain Aro-owned implementations and existing user/data contracts.
5. **Prune *before* merge:** identify useless/duplicative features, stale Hermes-specific assets, unused dependencies, scripts, legacy references and unwanted frontend files **in staging**. Delete only verified unused candidate files or intentionally retired Aro components with tracked justification, dependency review, migration plan and regression tests. Never perform bulk cleanup on `AroMain`; never interpret names alone as proof of uselessness.
6. **Aro-native identity:** use Aro names, UX, process identity, installer/update ownership, CLI entry points and configuration as the canonical direction. Replace internal Hermes-derived identifiers iteratively with compatibility shims and data migrations, validated per release. **Keep MIT LICENSE, NOTICE and applicable copyright attribution**; this is legally and historically distinct from product branding.
7. **Gated integration:** create a PR from cleaned staging into `AroMain`. Require tests, static analysis, security and secret scanning, data migration/rollback verification, license notice checks, user-facing Aro brand check and explicit review. **No automatically merging upstream commits to `AroMain`.**
8. **Protect the target:** require a repository ruleset/branch protection on `AroMain` (PR-only updates, required CI and reviewer approvals, no force push or deletion), plus a rollback tag or recorded pre-merge commit. As of the decision, protection is **not configured**, so enforce this before claiming mainline safety.
9. **Keep owner records canonical:** update Aro's existing ADRs, research and release docs without generating duplicate authorities. Independent Orbit project code is excluded.

## Options considered

- **Full upstream mirroring / recurring automated merge:** rejected; too much unnecessary code, unwanted UI changes and regression risk.
- **Security-only sync forever (old ADR 0003):** superseded because it misses useful functional and architecture improvements.
- **Selective but manual discovery:** possible fallback, but recurring read-only discovery reduces missed opportunities.
- **Automated discovery + curated adaptation + pre-merge cleanup + reviewed integration:** accepted.

## Operational pipeline

`Hermes upstream changes` → `read-only daily/weekly candidate inventory` → `Aro-vs-upstream impact comparison` → `KEEP/ADAPT/SKIP decision` → `working branch based on AroMain` → `remove unwanted code and unused dependencies` → `Aro-brand and compatibility audit` → `tests/security + independent review` → `approved PR merge into AroMain`.

### Merge blockers

- No test evidence or unresolved baseline CI failures.
- Unverified removal of imports, migrations, data, CLI/TUI/API contracts or bundled assets.
- Upstream-origin UI or product branding leaking into Aro user-facing surfaces.
- Missing original license notices or unreviewed security exposure.
- No branch protections on `AroMain`.
- An upstream report claiming that a change is "good" without reviewed diff and acceptance evidence.

## Implementation state

This ADR records a decision only. A read-only Git-history intake script is staged in the integration branch, but no scheduled workflow is active on default `main`, no upstream code has been imported, and no integration has merged into `AroMain`.
