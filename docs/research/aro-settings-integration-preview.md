# Aro Settings integration preview — S0 through S4

**Read-only review target / NOT a release, NOT an approved merge.**

## Pinning
- Base `AroMain`: `f0ef52ced6e4be21fba1cb7c753cecfe2513f410`
- Source draft PRs: [#27 Companion](https://github.com/samjuniors/Aro/pull/27), [#28 S0/S1](https://github.com/samjuniors/Aro/pull/28), [#29 S2 Appearance](https://github.com/samjuniors/Aro/pull/29), [#30 S3 Import Safety](https://github.com/samjuniors/Aro/pull/30), [#31 S2 Workspace/Developer](https://github.com/samjuniors/Aro/pull/31) and [#32 S3 Saved Permissions](https://github.com/samjuniors/Aro/pull/32).
- [Issue #26 Settings roadmap](https://github.com/samjuniors/Aro/issues/26); [Notion S0–S6 plan](https://app.notion.com/p/4134f681d488819dbc60cff8b780d6bc).
- Integration-only branch: `integration/aro-settings-s0-s4-review`

## Integration work completed (source composition, not test execution)

1. All 35 distinct source files modified or added in the six draft PRs were staged against the pinned `AroMain` tree; the PR #31 file variants supersede their older #29 versions because PR #31 is a stacked descendant of #29.
2. Manually combined the four overlapping `config-settings.tsx` edit sets:
   - Aro-owned dynamic config descriptors/search and inactive voice-provider disclosure (#28).
   - Untrusted configuration import validation before autosave (#30).
   - Device-local Git/Advanced preferences with backend-disconnect fallback (#31).
   - Read-only saved Security preference summary (#32).
3. Combined `config-settings.test.tsx` tests from #31 (offline local controls) and #32 (saved security summary), preserving earlier import and scoped autosave tests.
4. Preserved all original provider adapters, PETDEX assets and voice engines; maintained old settings deep links and storage aliases. No Aro palette redesign or main Codex-style shell modification.

## Manual QA and conflict notes

- Overlapping source files: `config-settings.tsx`, `config-settings.test.tsx`, `settings-manifest.ts`, `AroAppearanceSettings.tsx`, `AroAppearanceSettings.test.tsx`. The latter three use PR #31's stacked version; the first two required explicit merge composition.
- Static API metadata indicates GitHub Actions jobs fail before a runner starts (reported `0ms` billable runtime, empty steps/runner), but GitHub billing/runner restrictions are **not confirmed**.
- **Not run**: TypeScript, lint, Vitest, Playwright, native Desktop tests, real microphone, pet overlay and installer validation. Mergeability of individual PRs is not a test verdict.
- This tree is an integration candidate only. All six original PRs remain drafts; don't merge this branch or its originals automatically.
- The Aro product identity remains independent. Hermes is a legacy adapter/backend source; the app is not rebranded as Hermes, Codex or DeepSeek Harness.

## Required verification before review completion

- [ ] Codeowner review of combined `config-settings.tsx` semantics and project/profile scope.
- [ ] Fix GitHub Actions runner/permissions/billing or run the same pinned suite on a trusted real checkout; include exit codes and raw logs.
- [ ] Run `config-settings.test.tsx`, `dynamic-config-settings.test.ts`, `config-import-validation.test.ts`, `settings-search.test.ts`, `aro-relocated-settings-search.test.ts`, `AroAppearanceSettings.test.tsx`, `AroDeveloperSettings.test.tsx`, `AroWorkspaceGitSettings.test.tsx`, `saved-safety-overview.test.ts`, `voice-agent-orb.test.tsx` and `companion-status.test.ts`.
- [ ] Verify light/dark theme and single Aro Companion, voice on/off and pet skin, no duplicate floating UI, mic consent, keyboard and screen-reader, 100/125/150% Windows scale and legacy preference migration.
- [ ] Diagnose and fix remaining S1 effective policy source/precedence, backend revision-safe saves and per-capability runtime metadata; do not assume existing descriptors fully implement these.
- [ ] Keep binary/tool-schema reduction as a **measured S5 task**; hiding settings rows alone does not reduce installed size.
- [ ] Obtain founder acceptance and explicit merge order; pin new `AroMain` SHA before returning to the canonical master roadmap.

## Integration status

**SOURCE STAGED / VALIDATION HOLD.** In particular, this branch should **not** be released or merged into AroMain while GitHub Actions and Windows acceptance remain unavailable.
