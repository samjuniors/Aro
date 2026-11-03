# Local Settings milestone checkpoint — 2026-10-29

Implementation handoff: https://app.notion.com/p/4074f681d48881bab061e6442892d923
Settings audit: https://app.notion.com/p/4074f681d48881bd9c2be570161b8406

## Accepted direction and source ownership

Owner directed local work first, deferring remote CI. Codex is Aro's main UI; other themes are color palettes, not alternative application structures. Preserve the existing Codex shell, sessions, preferences and backend behavior.

Isolated Settings branch: `codex/settings-reachability-local`, created directly from verified AroMain `6bad47766472956d710a7c2b2a5c44bcbf9c723b`. Existing M0 branch/PR15 remains separate.

The owner subsequently requested inspection and continuation in the already-running app. Live app is served from the primary `codex/chatgpt-live-parity` checkout on port 5174. Its newer uncommitted navigation, titlebar, shell and theme changes are the visual reference. These differ from committed AroMain; isolated-build evidence must not be represented as validation of every primary-checkout change.

## Small Settings repair

- Resolve normal Appearance → General routes into the existing contributed Appearance slot. Keep it excluded from unrelated subpages.
- Name newly exported backups `aro-config.json`. Legacy `hermes-config.json` import remains accepted.
- Add accessible names to Export, Import and Reset actions.
- Add resolver/component and actual import/autosave regression coverage.
- Isolated suite uncovered an existing Cloud OAuth test locating the obsolete Hermes label; updated its locator to the current Aro label while preserving all OAuth assertions.

The production repair and its two behavior tests have also been applied to the active primary checkout, preserving its existing Settings layout diff. No themes, source preferences, security controls, backend behavior or data migrations changed. No actual backup export/import or security setting was exercised against the owner's live data.

## Live running-app evidence

Windows Computer Use inspected the owner's actual Aro Electron window:
1. Main Codex workspace present, with rail navigation, current project, chat and composer.
2. Profile menu → Settings → Appearance resolves to `#/settings?tab=config%3Aappearance&page=general`.
3. Before repair, General ended after Guided Tours, with the Aro contribution absent.
4. After hot reload, accessibility tree contains Aro Design System & Preferences and the existing controls. Export/Import/Reset now have accessible names.
5. Live palette was already Codex. Legacy structural-profile metadata still says Aro; no preference was changed during inspection.

Separate compatibility finding: the new primary shell CSS and some hooks are gated by the color-theme name `codex`. This conflicts with the owner's requirement that all colors retain the same Codex structure. Address as a separate bounded slice after preserving the current shell; do not claim that checking only `data-design` proves visual structure is invariant. No bulk selector replacement performed.

## Local validation

Windows x64; managed Node 26.7.0/npm 12.0.2, exact package-lock install in isolated worktree. System npm 11.13.0 was correctly rejected by repository engine policy. Fresh isolated install restored missing locked dependencies; no manifest/lock changes or engine/quarantine bypass.

| Check | Actual result |
| --- | --- |
| Resolver-integrated Appearance regression on baseline | FAIL as expected: contribution missing on resolved General |
| Focused Settings Vitest | PASS: 6 files, 16 tests |
| Broader Settings Vitest | 54 files passed; 432 tests passed; 1 stale Cloud-label test failed |
| Corrected Cloud OAuth file | PASS: 19 tests; original behavior assertions retained |
| Desktop typecheck before E2E addition | PASS |
| New E2E typecheck | Initial implicit-any error corrected with Electron event/item types; E2E tsc PASS |
| Changed-file ESLint | PASS with 0 errors; 2 pre-existing formatting warnings in Appearance |
| Normal production Desktop build | PASS; renderer, Electron main/preload and native staging; committed Aro icons retained |
| New real Electron Settings journey | PASS; disposable profile, real backend, mock provider, no inference |
| Existing no-provider onboarding + Settings journey | PASS: 3 E2E tests |
| Codex selection/color/persistence variant | PASS: 1 E2E test; verifies stored attributes, not full visual layout invariance |
| Backend config/profile/redaction | PASS: 3 files, 9 tests, mandatory scripts/run_tests.sh |
| Active primary-checkout focused tests including Codex appearance | PASS: 5 files, 11 tests, 55.65 seconds |
| Active primary-checkout full Desktop typecheck | PASS: renderer, Electron, E2E and builder config |
| Remote CI and protection | Deferred by owner; release gates remain HOLD |

Commands:
- `node node_modules/vitest/vitest.mjs run --project ui src/app/settings --maxWorkers=2` from Desktop using the appropriate repo-relative runner path.
- `npm run typecheck`, `npm run build` from Desktop under managed Node/npm.
- `node node_modules/@playwright/test/cli.js test e2e/settings-appearance.spec.ts e2e/onboarding.spec.ts --workers=1 --retries=0 --reporter=list` using the appropriate repo-relative CLI path.
- `HERMES_PYTHON=<M0 PM test interpreter> HERMES_TEST_WORKERS=2 bash scripts/run_tests.sh tests/hermes_cli/test_web_server_config_offloop.py tests/hermes_cli/test_web_server_auto_archive_profile_config.py tests/hermes_cli/test_redact_config_bridge.py`.

The Electron test uses existing disposable fixture homes and a mock provider, exercises real navigation, keyboard activation, preference reload, and real JSON export via Electron will-download saved inside the sandbox. Screenshots are retained under Desktop test-results; no screenshots of the owner's conversation were saved into Git.

## Extended dependency audit

This extends the 18-key inventory in PR15; it is not exhaustive removal approval.

| Surface | Source of truth / consumer evidence | Disposition |
| --- | --- | --- |
| Appearance theme/mode | themes/context.tsx; global/per-profile theme/mode keys plus aro.theme/conductor.theme compatibility | KEEP; color-only changes must retain Codex shell |
| Text/font/zoom | chat-text-scale store; scoped desktop.font_family/terminal.font_family REST; Electron zoom IPC | KEEP |
| Layout/display | interface-mode, session-list-density, tabstrip-prefs, titlebar-app-actions, backdrop, layout stores | SIMPLIFY presentation; preserve keys |
| Translucency/minimize | machine capability gates; translucency store; native IPC | HIDE unsupported only |
| Popout | composer-popout keys and migrations | KEEP; SIMPLIFY presentation |
| Text direction/timeline/diffs/reasoning | dedicated stores and renderer consumers | KEEP accessibility and presentation preferences |
| Embeds | embed-consent mode/allowlist/reset | KEEP privacy |
| Tips/tours/hearts/pet | tips/tours/vibe-hearts stores; pet asset/backend trace incomplete | MOVE candidates; no removals |
| Aro profiles/flags/merge preference | design-axes.ts conductor keys; flags.ts aro.features; AroAppearanceSettings | MOVE developer controls; preserve persistence |
| Provider accounts | providers-settings; api/config OAuth list/start/submit/poll/session/disconnect | KEEP lifecycle; SIMPLIFY navigation |
| Provider endpoints/local models | providers config/credential lifecycle; capability-gated downloads | KEEP; HIDE unavailable |
| Tool/settings credentials | useEnvCredentials → scoped /api/env; reveal token and rate limits | KEEP secret domains and profile reset |
| Vault credentials/sources | requestGatewayForAgent → methods_vault → vault_store / manager; enabled toggles in config; unlock passwords not stored | KEEP |
| Billing/credits/refill/plans | billing API → methods_session billing/subscription RPCs → billing_view/subscription_view/nous_billing | HIDE only by supported provider ownership; retain legitimate Nous integration |
| Gateway registry/encryption | Electron connections bridge; userData connection.json/connections.json; opt-in secret encryption | KEEP; no security changes |
| Updates | client updater independent of backend REST update/check and managed SSH updates | KEEP; update-feed/signing ownership still incomplete |
| Notifications/keybinds | native-notifications, completion-sound, keybinds stores; unavailable actions retain overrides | SIMPLIFY; preserve values |
| Sessions | archive/restore/delete API; lineage/tombstone/unread handling; config auto-archive shared with SessionDB | KEEP |
| Advanced | keep-awake, quick-entry capability, warm backend pool | MOVE/KEEP; exact remaining machine traces incomplete |

Config-driven Settings ownership: ConfigSettings diff/autosave → typed Electron API → profile-bound REST PUT /api/config → strict read, mutation lock, deep merge and profile save. Web shares REST, CLI shares config get/set, TUI retrieves full config. Dynamic provider metadata and existing-key inferred schema prevent treating static imports as proof of no use.

Voice already filters provider-specific fields. Separate unconfirmed findings remain absent-STT-provider UI/local versus backend/autodetect and delegation concurrency doc default drift. Do not change these without reproductions.

## Next local gate

Finish primary-checkout regression verification and preserve a reviewable local patch/checkpoint. Then decouple Codex shell structure from palette selection with color-switch visual tests; audit/move developer controls individually, retaining all stored values. Providers/Credentials IA follows complete consumer/deep-link coverage. No removal is approved. No merge/release is permitted by local-only validation.

## 2026-11-02 consolidated-source Settings revalidation
Baseline 0c9d610b9c on codex/notion-roadmap-continuation: 17 Settings component tests PASS; rebuilt Desktop PASS; existing real Electron Appearance/persistence/keyboard/export/narrow journey PASS (21.1s, retries 0). Updated stale test navigation to current profile menu and fixed Codex shell/Appearance heading contracts; no product UI replacement. E2E TypeScript and targeted zero-warning ESLint PASS. Full evidence and failure-to-pass account: ../../.agent/aro-program/evidence/local-continuation-2026-11-02.md. Remote G0 remains HOLD by owner deferral; no release certification.
