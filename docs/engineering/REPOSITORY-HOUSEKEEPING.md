# Repository Housekeeping

- Status: in progress
- Target branch: `AroMain`
- Tracking: [PR #79](https://github.com/samjuniors/Aro/pull/79)

## Objective

Make the OLYQA repository maintainable and release-ready without removing working product behavior, upstream compatibility contracts, required attribution, or historical evidence.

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
- Review the [live PR queue](https://github.com/samjuniors/Aro/pulls) and its dependencies before merging or changing branch settings.
- The README describes OLYQA as a public prerelease and calls out a release installer filename/version discrepancy. This needs verification against current release assets and build configuration before correction.
- The root `.gitignore` contains extensive inherited Hermes/runtime rules and multiple explicit unignore exceptions. These may be intentional compatibility protections; no broad simplification is safe without testing.
- Python project metadata retains the `hermes-agent` distribution identity. This is a compatibility-sensitive contract, not automatically a cleanup defect.
- The master roadmap contains historical checkpoints and explicit preservation/hold instructions. Historical records must not be rewritten as though they were freshly verified.

These observations are a starting point, not a complete repository inventory. No source files, dependencies, branches, releases, or product behavior have been removed or modified as part of this initial planning commit.


## Repository inventory snapshot (2026-12-11)

Verified against the complete recursive Git tree for `AroMain` at `fe39b1d16c`:

- 18,098 tracked files and 1,360 tracked directories.
- 41 top-level directories, including `apps/desktop`, `aro_cli`, `aro_platform`, `agent`, `providers`, `gateway`, `tools`, `plugins`, `skills`, `web`, `website`, and `prototype`.
- The tree also contains retained Hermes-named modules and platform/CLI directories. Their names alone do not prove they are obsolete; treat them as compatibility-sensitive until references, packaging, tests, and migration contracts are traced.
- Largest tracked items include design/media assets, documentation/reference corpora, generated API contract JSON, and large test fixtures. Size alone is not grounds for removal.

### Dependency topology snapshot

- Root npm workspace: `package-lock.json` declares lockfile version 3, and its root entry matches `package.json` for name, version, workspaces, and Node/npm engine constraints.
- All seven root workspace manifests discovered in the recursive tree are present in the root lockfile, and their package names and declared versions match the corresponding lock entries.
- Six npm lockfiles are tracked: the root workspace, website, Photon sidecar, WhatsApp bridge, OLYQA Cloud Gateway, and a separate node-gyp lockfile under `nix/`. These are not all root workspace members; preserve independent install boundaries unless build scripts prove otherwise.
- Two tracked Python lockfiles exist: root `uv.lock` and `pm/uv.lock`. The PM project declares an independent uv workspace with no members, intentionally isolating its dependency resolution.
- `.nvmrc` selects Node 26; the root manifest allows Node 22.22+, 24.11+, or 26+. `.python-version` selects Python 3.14; the root Python metadata retains a broader updater-compatibility range while PM is constrained to Python 3.14.
- `.gitattributes` marks `web/package-lock.json` as generated, but that path is absent from the complete tracked tree. This is a stale/inert attribute candidate, not a runtime defect; leave it unchanged until the intended web lockfile ownership is confirmed.

These checks establish metadata alignment only. They do not replace `npm ci`, `uv lock --check`, package builds, or local clean-checkout validation.


## Production-readiness blockers observed (2026-12-11)

These are not changed by this housekeeping PR, but they must remain visible in the repository acceptance workstream:

- GitHub release metadata confirms `v1.0.0-beta.1` is a prerelease and its Windows installer asset is named `Aro-0.0.0-x64-setup.exe`. The README already flags this version-label discrepancy. Do not rename a published asset or move tags as routine housekeeping; trace the version source and use a dedicated, tested release correction.
- Open issue [#5](https://github.com/samjuniors/Aro/issues/5) records 70 failing legs in the scheduled Install & Update E2E matrix from the 2026-12-11 run. Treat install/update acceptance as blocked until each failure class is root-caused or explicitly classified as a known historical-release limitation.
- Open PRs #75 and #76 contain related desktop runtime and Windows CI fixes, while #77 is a draft credential-redaction change. They are independent work and must not be folded into repository housekeeping or merged without their own review and evidence.

A public prerelease plus unresolved install/update failures is not production-stable. Repository tidiness alone cannot satisfy release readiness.


## Branch and merge governance snapshot (2026-12-11)

- GitHub lists 63 branches. The branch listing reports `protected: false` for all 63, including default `AroMain` and legacy `main`.
- The repository rulesets endpoint returned an empty list. The branch-protection detail endpoint returned HTTP 403 to this integration, so required-check/review settings could not be inspected directly.
- `.github/CODEOWNERS` explicitly warns that it does not block merges unless required-review rules are configured separately.
- This governance gap is tracked in [issue #80](https://github.com/samjuniors/Aro/issues/80): require pull requests, required CI checks, and appropriate owner review on `AroMain`; prevent unreviewed direct pushes.
- No branch was deleted. Branch age, merged status, open PR references, and unique work must be reconciled before any deletion; branch names alone are insufficient evidence.
- Two concrete cleanup candidates are now evidenced but intentionally untouched: legacy `main` is 589 commits behind `AroMain` with zero commits ahead and no PR referencing it; `chore/aro-production-repository-cleanup` is 287 commits behind with zero commits ahead and only closed PR #41. Confirm no external/worktree dependency and obtain explicit authorization before deleting either ref.

Housekeeping remains separate from active product, security, CI, and competitor-watch work.

## Evidence log

| Date | Work | Result |
| --- | --- | --- |
| 2026-12-11 | Initial GitHub metadata and selected-file inspection | Completed; full tracked-file inventory and local test execution still required |
| 2026-12-11 | Created isolated housekeeping branch from `AroMain` | Completed |
| 2026-12-11 | Removed two exact duplicate `.gitignore` entries | Completed; ignore semantics unchanged; full filesystem inventory and local checks remain pending |
| 2026-12-11 | Aligned root `AGENTS.md` branch guidance with `AroMain` | Replaced stale `main` references in contributor instructions and removed the destructive `reset --hard` recipe in favor of preserving-work rebase/merge guidance |

## Change log

Changes should be recorded here with commit/PR links, affected paths, checks run, and known limitations.

- `AGENTS.md`: changed the contributor guidance's three "current main" references to `AroMain`; removed the destructive branch-sync recipe. The replacement uses the actual PR target and distinguishes unpublished commits from a shared branch. No product code changed.
- `.gitignore`: removed the second occurrence of `__pycache__/` and `run_datagen_megascience_glm4-6.sh`. These were exact duplicate lines; no pattern meaning or order relative to negation rules changed. Verified with local `git check-ignore --no-index` against the base and proposed rule sets.

## Continuation (2026-12-12)

### Current baseline and completed housekeeping

- Updated the canonical local clone from `AroMain` at `caa4c6d` to the fetched `AroMain` head `05bfe8a`; the clone was clean before the fast-forward.
- Created a dedicated worktree and branch `codex/repository-housekeeping-2026-12-12` from that head. No runtime logic or dependency manifests were changed; two stale Python module docstrings were corrected.
- PRs [#79](https://github.com/samjuniors/Aro/pull/79), [#93](https://github.com/samjuniors/Aro/pull/93), and [#95](https://github.com/samjuniors/Aro/pull/95) are merged. Issues #84 and #86 are closed. Issue #5 and issue #80 remain open.
- The previously recorded PR #79 follow-up worktree was absent on the connected machine. Its Git worktree metadata remains; it was not pruned. The uncommitted files from that missing directory could not be recovered, so this continuation was reconstructed from the current checkout and verified repository state.

### Documentation registry and link audit

- The repository contains 1,120 tracked Markdown files in the scanner's scope; the registry contains 1,119 rows because it excludes itself.
- Updated `.agent/aro-program/tools/reconcile-docs.mjs` to preserve curated status, superseded-by, owner-phase, and verified-date metadata. New documents default to `UNVERIFIED`; a missing verification date no longer becomes today's date. Existing `ACTIVE` rows without a valid verification date are downgraded to `UNVERIFIED`.
- New documents under the frozen design-system and UX-assembly directories also default to `UNVERIFIED`; existing curated rows retain their established status.
- The scanner removes fenced and inline code before checking inline Markdown links/images, resolves repository-root and relative paths, checks case mismatches, excludes out-of-repository paths, and ignores external URLs and explicit placeholders. It intentionally skips upstream-root references in the Unsloth documentation mirror and source-tree references in the generated DeepSeek third-party notice.
- Reference-style Markdown links and raw HTML links are not scanned; these remain documented limitations.
- Latest scan (2026-12-12): **0 unresolved supported inline-link targets**, **164 unverified documents**, and **955 dated documents within the 90-day threshold**. A second consecutive generation produced an identical registry SHA-256, confirming idempotence.
- Repaired stale local links in `apps/desktop/BUILDING.md`, `scripts/build/README.md`, and the research-writing skill references. The code-wiki getting-started template now describes its generated diagrams directory without asserting that the generated directory exists in this source tree.
- Removed the obsolete `.gitattributes` rule for `web/package-lock.json` after confirming that the file is neither present nor tracked.
- Updated CLI/dashboard guidance to use the canonical `aro_cli/` implementation paths and root npm workspace commands. Legacy `hermes_cli/` test references remain where they are still the compatibility test location; web-router and PTY tests are under `tests/aro_cli/`.

### Verification and remaining blockers

- Passed on the connected Windows machine (Node 26.12.1 / npm 11.20.0): `node --check .agent/aro-program/tools/reconcile-docs.mjs`, `node .agent/aro-program/tools/reconcile-docs.mjs --check-stale`, a second-generation SHA-256 idempotence check, `git diff --check`, and Python compile validation for the two updated modules. `aro_cli.main dashboard --help` was verified using the canonical project virtual environment.
- The second registry generation was byte-identical to the first stable generation. The first hash comparison captured a one-time metadata normalization; a subsequent run confirmed idempotence.
- `npm ci --no-audit --no-fund` passed (1,331 packages installed). `npm run check --workspace web` passed: TypeScript check, 51 Vitest files / 369 tests, and ESLint with 0 errors and 26 existing warnings. `npm run build --workspace web` passed and emitted `aro_cli/web_dist/index.html`; the generated bundle is ignored by Git.
- Targeted PTY and CLI regression tests passed on the connected Windows machine: **31 passed, 3 skipped** across `test_pty_bridge.py`, `test_win_pty_bridge.py`, `test_web_server_pty_import.py`, `test_skills_hub.py`, and `test_legacy_module_entrypoint.py`. The missing `pytest-asyncio` plugin was loaded from a temporary directory; no project or global Python environment was changed.
- Skill tooling and CLI regression tests passed: **114 passed, 4 skipped** across `test_skill_linter.py`, `test_skill_manager_tool.py`, `test_skill_manage_batch.py`, `test_legacy_module_entrypoint.py`, and `test_skills_hub.py`. The same temporary pytest plugin was used; no project dependency or environment was changed.
- `uv` is not installed on this PC, so `uv lock --check --offline` was not run. The desktop build and full Python/product test suites remain unrun. No runtime behavior or dependency lockfile changed; the two Python changes are docstring-only.
- The current install/update issue #5 reports 68 failing matrix legs. It remains a production-readiness blocker; targeted PR checks are not a substitute for the complete supported matrix.
- Issue #80 remains open. Repository branch protection and required-check enforcement are not established by this work.
- The remote branch `claude/windows-only-tests` was not deleted. Current comparison against `AroMain`: 97 commits behind and 17 ahead. `git cherry` identifies six commits whose patches are not present on `AroMain`, including a desktop runtime fix and desktop E2E changes; deleting the branch would discard unreconciled work. The merged PR #76 does not establish that the branch's full current content is redundant. Preserve it until those commits are reviewed and either ported or explicitly abandoned.
