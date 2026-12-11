# Repository Housekeeping

Status: in progress  
Target branch: `AroMain`  
Working branch: `chore/repository-housekeeping-2026-12-11`

## Objective

Make the Aro repository maintainable and release-ready without removing working product behavior, upstream compatibility contracts, required attribution, or historical evidence.

This is an execution plan, not a claim that the repository has already passed a production audit.

## Operating rules

1. Work from a fresh branch based on the current `AroMain`.
2. Inspect the actual files and their references before changing or deleting them.
3. Classify findings as confirmed defect, confirmed dead/obsolete material, duplication, generated/runtime artifact, documentation drift, or unresolved.
4. Prefer small, independently reviewable changes.
5. Preserve existing integrations and compatibility contracts unless a migration is explicitly designed and tested.
6. Run focused checks for each change and broader checks at the end of each workstream.
7. Never delete branches, history, releases, user data, or files merely because they appear old.
8. Record commands, results, limitations, and rollback notes. Do not describe unrun checks as passing.
9. Do not merge or release without review of the complete diff and successful applicable CI.

## Workstreams

### 1. Repository foundation

- [ ] Capture current default branch, HEAD, branch inventory, open PRs, and CI state.
- [ ] Inventory tracked files, file sizes, generated artifacts, and repository-level configuration.
- [ ] Review ignore rules for redundant, ineffective, overbroad, and contradictory patterns.
- [ ] Verify that required source/data files are not accidentally ignored and runtime/build output is not tracked.
- [ ] Review branch naming and stale-branch candidates; do not delete branches in this workstream.

### 2. Structure and ownership

- [ ] Map top-level directories to maintained product surfaces and owners.
- [ ] Identify duplicate implementations and obsolete prototypes through import, build, test, and workflow references.
- [ ] Identify generated/vendor/runtime content and verify its source-of-truth.
- [ ] Propose moves or removals only with reference and compatibility evidence.

### 3. Dependencies and build reproducibility

- [ ] Map Python project metadata, lockfiles, npm workspaces, and package ownership.
- [ ] Identify unused, duplicated, conflicting, and unpinned dependencies.
- [ ] Verify supported runtime versions and platform-specific build constraints.
- [ ] Change dependency sets only with lockfile regeneration and relevant tests.

### 4. Code quality and architecture

- [ ] Locate dead code, duplicate helpers, circular dependencies, and unclear module boundaries.
- [ ] Check lint, formatting, typing, and static analysis coverage.
- [ ] Preserve runtime, provider, tool, MCP, session, CLI, web, and desktop contracts.
- [ ] Refactor incrementally with behavior tests.

### 5. Tests and CI/CD

- [ ] Inventory workflows, required checks, platform lanes, and release gates.
- [ ] Separate infrastructure failures from product/test failures.
- [ ] Identify flaky, redundant, missing, and unowned tests.
- [ ] Verify clean-checkout install, build, and test paths on supported platforms.

### 6. Documentation and release engineering

- [ ] Reconcile README, installation, contribution, architecture, and roadmap guidance.
- [ ] Remove contradictory or stale instructions only after confirming current behavior.
- [ ] Verify version sources, package metadata, installer names, update feeds, and release notes.
- [ ] Preserve license, NOTICE, and third-party attribution.

### 7. Security and production acceptance

- [ ] Review secret scanning, credential handling, permissions, and sensitive generated files.
- [ ] Review dependency and workflow supply-chain controls.
- [ ] Verify packaging, signing expectations, update/rollback behavior, and release artifacts.
- [ ] Publish a final evidence-based readiness report with unresolved risks.

## Initial observations (2026-12-11)

Verified from GitHub metadata and selected repository files:

- The default integration target is `AroMain`.
- A prior branch named `chore/aro-production-repository-cleanup` is 285 commits behind `AroMain` and has no commits ahead; it is not the base for this effort.
- Ten pull requests were reported open during the initial inspection. Their scope and dependencies must be reviewed before any action.
- The README describes Aro as a public prerelease and calls out a release installer filename/version discrepancy. This needs verification against current release assets and build configuration before correction.
- The root `.gitignore` contains extensive inherited Hermes/runtime rules and multiple explicit unignore exceptions. These may be intentional compatibility protections; no broad simplification is safe without testing.
- Python project metadata retains the `hermes-agent` distribution identity. This is a compatibility-sensitive contract, not automatically a cleanup defect.
- The master roadmap contains historical checkpoints and explicit preservation/hold instructions. Historical records must not be rewritten as though they were freshly verified.

These observations are a starting point, not a complete repository inventory. No source files, dependencies, branches, releases, or product behavior have been removed or modified as part of this initial planning commit.

## Evidence log

| Date | Work | Result |
| --- | --- | --- |
| 2026-12-11 | Initial GitHub metadata and selected-file inspection | Completed; full tracked-file inventory and local test execution still required |
| 2026-12-11 | Created isolated housekeeping branch from `AroMain` | Completed |
| 2026-12-11 | Removed two exact duplicate `.gitignore` entries | Completed; ignore semantics unchanged; full filesystem inventory and local checks remain pending |

## Change log

Changes should be recorded here with commit/PR links, affected paths, checks run, and known limitations.

- `.gitignore`: removed the second occurrence of `__pycache__/` and `run_datagen_megascience_glm4-6.sh`. These were exact duplicate lines; no pattern meaning or order relative to negation rules changed. Verified by fetching the updated file and checking each occurs once. No local Git status or test run was possible because no remote desktop device is connected.
