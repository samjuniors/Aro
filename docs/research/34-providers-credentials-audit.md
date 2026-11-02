# Providers and Credentials — next local Orbit slice

Date: 2026-10-29. Source: existing Notion implementation handoff, M2 section 4 and M3 PR-B. This is a scoped evidence note, not a replacement roadmap.

## State

Orbit project `aro`, root `E:/Projects/SamjuniorsProducts/Aro`; build `aro-m2-providers-credentials` advanced to IMPLEMENT after the owner approved the shown bounded plan with “OK START CONTINUE”. No subagent was launched. The local navigation slice is implemented and validated below. Credential handlers, secret values and persistence formats are unchanged.

The previous Orbit M0-only checkpoint was stale. Appearance reachability, backup naming and Codex palette separation have since passed their local validation; see the current Notion appendices and `33-codex-shell-palettes.md`. G0/release remains HOLD, with CI deferred by owner.

## Next bounded plan

1. Complete the provider/credential/vault ownership map and historic-link matrix.
2. Verify existing category, search, URL and profile/connection contracts; add only missing behavior tests when a proposed change needs them.
3. Prepare PR-B navigation that clarifies Accounts & Providers versus Credentials while preserving the existing handlers, URLs and credential domains. Keep Codex structure fixed. No removals or backend consolidation by assumption.

Acceptance: all relevant legacy links/search hits still reach the right control; provider/tool/settings/vault boundaries and selected profile/connection are preserved; local tests and real navigation evidence pass. Full M2 consumer mapping and deletion approval remain incomplete.

## Initial ownership and link matrix

| Existing destination | Domain / scope | Contract to preserve | Disposition |
| --- | --- | --- | --- |
| `tab=providers&pview=accounts` | OAuth/provider accounts; settings request profile | ProvidersSettings → listOAuthProviders/disconnectOAuthProvider and provider onboarding | KEEP behavior; SIMPLIFY navigation |
| `tab=providers&pview=keys` | Provider-category environment credentials; authoritative provider metadata and shared provider_profiles | Shared useEnvCredentials; provider identity comes from backend catalog before legacy prefixes | KEEP scope/category; SIMPLIFY navigation |
| `tab=providers&pview=custom-endpoints` | Provider configuration plus credential lifecycle | Existing endpoint list/upsert/validate/activate/delete APIs | KEEP |
| `tab=providers&pview=local` | Capability-gated local models | Preserve historical link and unavailable state even when local choice is hidden | HIDE unsupported UI only |
| `tab=keys&kview=tools&key=<name>` | Environment metadata category tool; excludes channel_managed | Shared credential fetch/edit/reveal/save/remove, request profile; only consume a link if target is renderable | KEEP; SIMPLIFY navigation |
| `tab=keys&kview=settings&key=<name>` | Categories setting and gateway-wide messaging; excludes channel_managed platform entries | Same scoped environment lifecycle; platform-managed credentials remain owned by Messaging | KEEP distinct category |
| `tab=vault&page=credentials` | Owner-bound encrypted vault; separate from environment key storage | requestGatewayForAgent and vault.list/add/remove | KEEP separate credential domain |
| `tab=vault&page=sources` | External vault source enable/lock/unlock | Owner-bound manager state; complete migration/consumer trace still needed | KEEP |

Sources inspected this pass: `settings/index.tsx`, `providers-settings.tsx`, `keys-settings.tsx`, `env-credentials.tsx`, `subpages.ts`, `other-subpages.ts`, `settings-search.ts`, and backend `hermes_cli/web_routers/config_env.py`. Earlier vault ownership evidence is retained in the Notion audit; complete key-level migration and downstream consumer coverage is still open.

Important constraints:

- Providers and Keys use custom `pview`/`kview` routing; they are not ordinary entries in OTHER_SUBPAGES. A generic subpage rewrite would miss these contracts.
- Search serializes providerView as `pview` and keysView as `kview`; query targeting must survive any grouping change.
- useEnvCredentials clears fetched metadata, pending edits and revealed values on profile change. Passing null would target the primary backend; Settings uses the selected request profile instead.
- Reveal requires token/rate-limit handling in the backend. No audit of labels grants permission to weaken it.
- This note contains metadata and paths only, never actual credential values.

## Actual local baseline

Windows x64, managed Node 26.7.0, current primary checkout `codex/chatgpt-live-parity` at HEAD `6bad4776` plus owner-authorized uncommitted UI:

```text
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/subpages.test.ts src/app/settings/settings-search.test.ts src/app/settings/keys-settings.test.tsx src/app/settings/providers-settings.test.tsx src/app/settings/vault-settings.owner.test.tsx --maxWorkers=2
```

Result: **PASS — 5 files, 28 tests, 9.15 seconds**, exit 0. No live provider account, vault unlock, secret reveal or real credential mutation performed. Existing broader A→B→A and real navigation evidence must be mapped/run for the final proposed slice; these 28 tests do not establish full G2 completion.

## PR-B local implementation and ownership evidence

The owner-approved slice adds one presentation-only grouping helper after existing route links resolve. Providers is presented as **Accounts & Providers**. The existing Tools/Settings environment credentials and the vault's Passwords & Logins/Password managers destinations are grouped under **Credentials**. Provider API keys stay beside provider accounts and endpoints. All nine bundled locales include the two new group labels; existing route IDs and labels remain available.

`index.tsx` still builds each destination using the existing `openProviderView`, `openKeysView` or `openSettingsPage`. It still selects `ProvidersSettings`, `KeysSettings` and `VaultSettings` by the original `tab`. The grouping helper preserves each child ID, callback and active state; an active vault child now activates the Credentials branch and breadcrumb. The existing narrow dropdown receives the same grouped model.

Additional source trace supporting this slice:

| Domain | API and persistence | Existing downstream consumers and boundary |
| --- | --- | --- |
| Provider/tool/settings environment credentials | `src/api/config.ts`: GET/PUT/DELETE `/api/env`, POST `/api/env/reveal`; profile/capability scoping is retained. `hermes_cli/web_routers/config_env.py` binds the selected home, uses the existing credential lifecycle and secret `.env` storage. | Provider catalog metadata determines category/owner; tool/settings filters exclude `channel_managed`. Existing CLI configuration and gateway consumers continue reading the same profile state; navigation writes no new config. Reveal still requires the session token and enforces its existing rate limit. |
| Encrypted vault and external managers | `vault-settings.tsx` uses `requestGatewayForAgent(connectionId, scopeProfile, ...)`. `tui_gateway/methods_vault.py` binds `params.profile`; `agent/vault_store.py` stores `vault/vault.json.enc` under `get_hermes_home()`. | Browser fill remains model-blind; CLI and TUI use the same vault store. RPC listing returns metadata, not passwords. External manager enable/lock/unlock stays in existing handlers. Source toggles still use existing config. |

No schema, default, credential category, CLI/TUI/Web endpoint, migration, legal notice or backend implementation changed. Classification for this slice is **SIMPLIFY navigation / KEEP behavior**. It is not a complete key-by-key Settings consumer inventory or deletion approval.

### Final local validation

Windows x64, managed Node 26.7.0, branch `codex/chatgpt-live-parity`, HEAD `6bad4776` plus the owner's existing working tree. Commands run from `apps/desktop` unless noted:

```text
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/credential-navigation.test.ts src/app/settings/subpages.test.ts src/app/settings/settings-search.test.ts src/app/settings/keys-settings.test.tsx src/app/settings/providers-settings.test.tsx src/app/settings/vault-settings.owner.test.tsx --maxWorkers=2
node ../../node_modules/vitest/vitest.mjs run --project ui src/api/config-route-binding.test.ts src/store/settings-scope.test.ts src/app/settings/profile-scope.test.tsx --maxWorkers=2
npm run typecheck
npm run build
node ../../node_modules/eslint/bin/eslint.js src/app/settings/index.tsx src/app/settings/credential-navigation.ts src/app/settings/credential-navigation.test.ts
node ../../node_modules/@playwright/test/cli.js test e2e/credential-navigation.spec.ts --workers=1 --retries=0 --reporter=list
# Repository root; HERMES_PYTHON points to the PM-built isolated test interpreter:
bash scripts/run_tests.sh tests/tui_gateway/test_vault_methods.py tests/hermes_cli/test_redact_config_bridge.py
```

- Vitest: **30 passed / 6 files**, 9.55s; scope/API contracts: **19 passed / 3 files**, 3.72s.
- Python required isolated runner: **12 passed / 2 files**, 7.2s, no failures.
- Full renderer/Electron/E2E typecheck and normal production build: **PASS**, exit 0.
- Focused lint: **PASS**, no errors or warnings after new-test spacing correction.
- Real Electron with disposable home and real backend plus mock model discovery: **1 passed**, 12.9s, retries disabled. Seven historical routes cover accounts, provider keys, custom endpoints, tool keys, settings keys and both vault pages. Reload preserves the vault destination; narrow dropdown selection uses keyboard focus/Enter.
- Desktop and 720px screenshots inspected after disabling transient screenshot animations: `apps/desktop/test-results/credential-navigation-cred-f6b72--narrow-keyboard-navigation/credentials-wide.png` and `credentials-narrow.png`. The first narrow capture caught a transition; the settled repeat was reviewed successfully.
- Logs: `.cache/credentials-{tests,scope-tests,backend,typecheck,build,lint,e2e}.log`. Test fixtures clean up their own processes and disposable homes.

### Review boundary and next gate

Changes for this slice: `settings/credential-navigation.ts`, its two behavior tests, the small `settings/index.tsx` grouping call, two nav translation fields in `i18n/types.ts` and nine locale catalogs, `e2e/credential-navigation.spec.ts`, and this report. No new dependency.

At the initial navigation checkpoint, the full two-real-backend provider-setup A→B→A E2E was **NOT RUN** because its entry selectors targeted the previous shell. That integration gate has since passed in the continuation below. Complete offline/missing-capability and exhaustive Settings consumer coverage remain open. No claim of G0/G2 completion or release readiness.

No new commit, push or PR was created: owner requested local work first and the primary checkout contains unrelated staged/unstaged UI changes. PR-B must be extracted against the reviewed Codex baseline before publication. Rollback this slice by removing the grouping call/import, helper/test/E2E and the two added translation fields only; preserve prior Appearance/export/Codex and owner changes. Do not reset the checkout. Next: adapt the provider-owner E2E to the current Codex entry points, then review the isolated PR-B diff; PR-C progressive disclosure follows that gate.

## Continuation: Codex gateway/profile ownership gate

The real setup test reproduced an accessibility regression in the current Codex shell: `codex-shell.css` hides AroSidebar's `.sidebar-footer` and the statusbar, while `CodexProfileMenu.tsx` previously exposed navigation actions without gateway/profile choices. Its old fleet selectors could not reach the switcher. This is a capability-preservation fix, not a new connection manager.

`CodexProfileMenu` now composes the existing `ProfileSwitcher` with the same avatar trigger and profile identity header, retaining Settings, billing, keyboard shortcuts and About actions. The shared picker accepts presentation slots for its concrete Codex consumer. Existing local confirmation, fleet roster, canonical profile selection, connection selection and pending state remain owned by the shared picker. The regular picker defaults are unchanged. No new credential, config, backend, dependency or schema implementation.

Additional modified files: `src/aro/CodexProfileMenu.tsx`, its existing test, `src/app/chat/sidebar/profile-dropdown-switcher.tsx`, and `e2e/provider-setup-owner.spec.ts`. The regression test now enters through the real Codex avatar and existing menu, preserves all original wire/config ownership assertions, and handles the existing local-device confirmation. Its fixture uses private backend mode, disposable Windows app/temp paths and an early `--user-data-dir`. Its config probe uses production `hermes_yaml`, matching `hermes_cli/config.py`, rather than assuming standalone PyYAML is installed.

Actual final results (Windows x64, same branch/base):

```text
node ../../node_modules/vitest/vitest.mjs run --project ui src/aro/CodexProfileMenu.test.tsx src/aro/CodexNavigation.test.tsx src/app/chat/sidebar/profile-dropdown-switcher.test.tsx src/app/chat/sidebar/profile-rail-connect.test.tsx src/app/chat/sidebar/profile-rail-fleet.test.tsx src/app/settings/providers-settings.test.tsx src/app/settings/profile-scope.test.tsx --maxWorkers=2
node ../../node_modules/@playwright/test/cli.js test e2e/provider-setup-owner.spec.ts --workers=1 --retries=0 --reporter=list --output=../../.cache/provider-owner-e2e
node ../../node_modules/@playwright/test/cli.js test e2e/credential-navigation.spec.ts e2e/palette-shell.spec.ts --workers=1 --retries=0 --reporter=list
npm run typecheck
npm run build
node ../../node_modules/eslint/bin/eslint.js src/aro/CodexProfileMenu.tsx src/aro/CodexProfileMenu.test.tsx src/app/chat/sidebar/profile-dropdown-switcher.tsx
```

- **45 Vitest tests / 7 files passed**, 11.91s. Includes a new contract proving avatar profile selection reaches the shared action; opening Settings still does not switch profiles.
- Two real serve backends, A→B→A twice with different advertised models: **1 passed**, final retained run 23.4s, retries disabled. The test asserts exact target endpoint/profile for setup/readiness calls, no `reload.env` during scoped setup, unchanged local config, unchanged remote default config and no accidental local profile creation. Model discovery alone is a loopback fixture; no inference/OAuth or real credentials are used.
- Credential routes and seven-palette Codex geometry regressions: **2 passed**, 26.7s, retries disabled.
- Full typecheck and production build **PASS**. Focused lint and scoped diff whitespace checks **PASS**. An unsupported Testing Library `exact` option was corrected before the final typecheck.
- Initial failed runs exposed fixture startup paths, an unreachable picker, and the stale raw-YAML import; these were repaired rather than weakening ownership assertions. The real setup test passed twice after correction (24.8s and retained 23.4s).
- Logs: `.cache/provider-owner-{codex,unit,typecheck,build,lint,regression}.log`. Retained RPC receipts, import provenance and inspected screenshots: `.cache/provider-owner-e2e/provider-setup-owner-Setti-2c870-ay-profile-across-A-→-B-→-A/`. Both remote saved state and restored local screenshots were reviewed. The screenshot still contains the pre-existing “Hermes is ready” setup toast; record it as a user-facing naming follow-up, not a failed ownership assertion.

### Local extraction review

`git merge-base HEAD AroMain` and `git rev-parse AroMain` both returned `6bad47766472956d710a7c2b2a5c44bcbf9c723b`. Work remains on `codex/chatgpt-live-parity`, never AroMain. `.cache/pr-b/navigation-only.patch` contains 14 scoped files against that base: grouping call, ten translation files, helper and its test, and legacy-navigation E2E. It excludes prior export/Appearance and unrelated owner UI changes. `git apply --check --directory=.cache/pr-b/base .cache/pr-b/navigation-only.patch` **PASS** against a materialized base snapshot, with patch/snapshot line endings normalized locally. This proves patch applicability, not a separately tested branch.

The current Codex avatar integration depends on the uncommitted Codex baseline and is deliberately excluded from the navigation-only extraction. Review/preserve that baseline before publishing either slice; no automatic commit/push/merge. Roll back the avatar fix by reverting only the shared presentation slots and restoring its prior navigation-only menu, retaining owner work. Local provider ownership and regression gates now pass. Remaining gates are baseline separation/PR review, deferred protection/CI, and the wider M2 inventory. PR-C Model/Voice/Advanced progressive disclosure is the next roadmap slice after this review boundary.
