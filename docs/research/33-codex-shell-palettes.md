# Codex shell and color palettes — local checkpoint

Date: 2026-10-29. Owner direction: Codex is Aro's main UI; other themes supply colors. Remote CI is deferred. This report extends the existing implementation handoff, not its roadmap.

## Source and scope

Working checkout: `codex/chatgpt-live-parity`, based on AroMain `6bad47766472956d710a7c2b2a5c44bcbf9c723b`. The owner explicitly requested work against the newer running Codex UI. Existing staged/unstaged UI work is preserved; no commit, push, merge, source reset, or external code import was performed for this slice.

Before the change, roughly 300 CSS selectors and several render/layout paths tied Codex structure to `data-theme=codex`. Selecting another color palette changed navigation, workspace placement, fresh-chat/composer behavior and typography.

`data-aro-shell=codex` now selects the Aro shell independently of `data-theme`. Main-window boot and theme application preserve that marker. Codex shell/conversation/surfaces/task CSS use the structural marker; only the three actual Codex palette definitions retain the color-theme selector. Non-Codex palettes map the shell's existing color roles to Aro palette tokens. The Codex palette's original values remain its overrides.

The compact tools layout, route-page portal, fresh-chat intro and composer now follow the Aro surface rather than a color name. Theme changes retain the existing Codex typography; explicit chat-font preferences still take precedence. Native caption contrast reads the painted chrome for every Aro palette. DESIGN.md records this contract.

No provider, gateway, security policy, backend, persistence schema, saved theme value or legacy design-profile data was removed or migrated. Legacy structural-profile controls remain a separate audit/move candidate.

## Actual local validation

- Two behavior contracts were proven failing before implementation: a non-Codex palette lost the route-page work surface and compact tools behavior.
- Vitest: **7 files, 24 tests passed**, covering theme sync, Codex light/dark/native caption, compact workspace, page ownership, fresh-chat copy and navigation/profile menus.
- Desktop typecheck: **PASS**, renderer, Electron, E2E and builder configuration. Final E2E-only typecheck also passed after expanding composer coverage.
- Normal production Desktop build: **PASS**. Existing Aro artwork was consumed without regeneration.
- Focused ESLint: **PASS, zero errors**. New test whitespace warnings were corrected; existing warnings in the wider context.test.tsx are outside this slice.
- Real Electron journey: **PASS, 1 test, 16.6 seconds**, retries disabled. Uses existing disposable profile/home and mock provider; no real credentials or model inference.
- All seven palettes (Codex, Obsidian, Daylight, Nord, Ember, Paper, Ink) preserve identical rail/titlebar/Settings geometry and typography while colors change. Every palette also preserves composer position, width, radius and fresh-chat behavior. Codex persists through reload; 720px viewport retains the rail.
- Screenshots inspected: `apps/desktop/test-results/palette-shell-color-palett-9e8ec-shell-and-settings-geometry/{codex-desktop,daylight-desktop,codex-narrow}.png`. These are disposable-profile artifacts, not the owner's conversation. Test fixture used system light mode for Codex; dark palettes were exercised in the same loop, and explicit Codex dark/light transitions are covered by the existing unit contract.

Commands from `apps/desktop`, using the managed Node 26.7.0/npm 12.0.2 toolchain:

```text
npm run typecheck
npm run build
node ../../node_modules/vitest/vitest.mjs run --project ui src/aro/use-codex-compact-workspace.test.tsx src/app/page-search-shell.test.tsx src/themes/context.test.tsx src/themes/codex-appearance.test.tsx src/components/chat/intro.test.tsx src/aro/CodexNavigation.test.tsx src/aro/CodexProfileMenu.test.tsx --maxWorkers=2
node ../../node_modules/@playwright/test/cli.js test e2e/palette-shell.spec.ts --workers=1 --retries=0 --reporter=list
```

The initial visual run detected a font-stack change despite stable dimensions. The correction pins the incumbent Codex fallback typography on Aro while retaining explicit font selection; final geometry/typography/composer assertions pass.

## Review and rollback

Exact pre-change copies for the nine initially affected files are in `.cache/palette-separation-before/`; their scoped patch is `.cache/palette-separation.patch`. This is a partial rollback aid, not a complete snapshot of all existing user changes. Additional direct edits include intro/composer color-gate removal, tests and documentation. Do not reset the primary checkout to roll this back.

The owner's Aro window was no longer open when final live verification began; the built current source was validated through disposable Electron fixtures instead. No unrelated app was controlled.

The primary checkout contains unrelated UI edits and documentation removals. Do not commit them indiscriminately or recreate deleted `.agent` documents; the research index links this report. Separate the complete intended UI baseline before preparing a clean PR. G0 protection/remote CI and the exhaustive Settings dependency/removal gates remain HOLD; local success does not authorize release or deletion.


## 2026-10-30 — Recover and open the primary Codex app

Owner reaffirmed Codex as the main UI after an isolated intake-worktree test used older frontend source. Verified primary branch `codex/chatgpt-live-parity`; important current UI files remain staged/unstaged/untracked and were not reset or replaced. Rebuilt **the primary working source** using the existing prepared native dependencies/icons/stamp into its own `apps/desktop/dist`; compiler exit0 (`.cache/m6-primary-codex-build.log`). Generated renderer/main timestamps are 2026-10-30. This is a dirty local development artifact, not a release.

Current-source Vitest command from the existing validation section: **25 passed across 7 files, exit0,50.25s** (`.cache/m6-primary-codex-contracts.log`). Opened the visible Aro window from primary source with an explicit working PM-built Python override. Native screenshot/accessibility inspection confirms the Codex app navigation, header/sidebar and composer; document URL points to primary `apps/desktop/dist/index.html`. Boot log names the primary root and branch. Existing owner UI files were not edited for this recovery.

Backend became ready after launch. Existing Nous OAuth refresh is invalid and model-info probes timed out; authentication is left to the owner, with no login automation or provider-setting change. Subsequent automated palette acceptance uses the local fake provider and a fully separate Windows USERPROFILE/AppData/temp parent. Current-source palette acceptance is running; older intake-worktree browser results do not certify this UI. No commit, push, merge, CI activation or publication.


## Current-source palette acceptance and native fixture correction

The first palette runs failed at Electron bootstrap (`Failed to get userData path`) before UI assertions. Corrected the existing common E2E fixture to create its own native AppData/Roaming and AppData/Local directories and bind USERPROFILE/APPDATA/LOCALAPPDATA alongside HOME. This is five added test-fixture lines, not a product UI or security/config change. An initial outer test-environment setup also omitted its AppData directories; that setup failure is retained rather than called a product regression.

Current primary `palette-shell.spec.ts`: **1 passed,exit0,1.1m,retries0** (`.cache/m6-primary-palette-native-fixture.log`). All seven palettes preserve Codex shell/settings/composer geometry, color changes remain distinct, Codex persists through reload, and navigation remains visible at720px. Added one actual-Windows child contract `e2e/sandbox-profile.spec.ts`: **1 passed,exit0,2.4s**, checks native child homedir and existing AppData dirs stay under the disposable root and ambient environment is unchanged (`.cache/m6-native-sandbox-contract.log`). Existing UI/design work is preserved and the owner's visible Aro app is left open. A focused current-Codex reconnect/denial contract is running separately; no pending gate is counted as pass.


## Current Codex reconnect and denial gate — complete

Added `e2e/codex-session-recovery.spec.ts`, using the existing scripted local provider, common native fixture and gateway/proxy helpers. It asserts the current `data-aro-shell=codex` and app navigation, creates a real session, holds a streamed reply, drops the real socket through the loopback proxy, waits for a new connection, releases the stream and reloads. The recovered reply appears exactly once and the persisted user/assistant rows are unique. A subsequent real terminal approval is denied: the controlled disposable target remains, the denial reaches the local provider, the approval card clears and the turn settles. Final screenshot confirms the current Codex design remains active.

Initial new-test run stopped on an obsolete URL-hash identity assumption after the baseline reply had already completed. Corrected the test to reuse `storedSessionForMarker` against actual persisted storage, narrowing that existing helper's parameter type to the only field it reads (`hermesHome`); routing/product code remains unchanged. Final run: **1 passed,exit0,1.2m,retries0** (`.cache/m6-primary-codex-recovery-owner.log`). Screenshot/trace retained under `.cache/m6-recovery-evidence/`. This current-source evidence supersedes using the older intake frontend as UI acceptance.

Final scoped checks: E2E TypeScript `tsc -p tsconfig.e2e.json --noEmit` exit0 (`.cache/m6-e2e-typecheck.log`); ESLint on the two new tests and two modified helpers exit0/zero warnings (`.cache/m6-current-tests-lint-final.log`); tracked/new-file whitespace clean. Combined with prior results:25 UI contracts plus the palette, native sandbox and Codex recovery journeys pass. No broader full-suite or release claim.

Prepared only the scoped test changes in `.cache/m6-codex-acceptance-review/primary-test-contracts.patch`, with SHA256/apply/source-match evidence and an explicit exclusion of the owner's existing UI design. No product UI files, provider settings or prompts were replaced. The main visible Aro app is left open. A final activation attempt detected user interaction, so no further UI input was issued. Existing Nous credential refresh needs owner sign-in; no login automation. Remote CI/protection/dispatch/publication and broader cross-surface acceptance remain open/deferred. Intake/runtime review patches remain separate.
