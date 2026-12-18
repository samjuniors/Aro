# Aro agent handoff

Entry point for a fresh agent. Read repository instructions and PROGRAM.md, then the
active continuation and Next exact work in MASTER-ROADMAP.md. That roadmap owns live
execution status; this file routes context and records the handoff snapshot only.
Do not require the previous chat or restart project intake.

Pending competitor-watch work (draft PRs, branches, patches) is tracked in
`evidence/competitor-watch/patches/INDEX.md`; check it at every session start (START.md step 4b).

## SEC-01 worker shutdown ownership correction — 2026-12-02

**Local fix verified; SEC-01 remains OPEN.** Working branch
`feat/aro-ui-audit-vs-claude-code`, base HEAD
`b4fc5f8e0575287d5c2603663325259b4057917b`. The checkout contained 79 existing
modified/untracked status entries before this slice; preserve all of them. This slice
changed only `apps/desktop/electron/aro-runtime-supervisor.ts`,
`apps/desktop/electron/aro-runtime-supervisor.test.ts`, and this handoff note.
Nothing was staged, committed, pushed, merged, installed, or released.

- `stopWorker()` no longer clears `worker.child` or reports `stopped` after an
  unverified forced shutdown. It retains the child reference, reports `unavailable`,
  and throws `ARO_WORKER_STOP_FAILED` while the process has no confirmed exit code
  or signal code.
- `startWorker()` refuses to spawn a replacement while that prior child remains
  alive and shutdown is unverified. A later confirmed exit still flows through the
  existing exit handler and clears ownership.
- Regression coverage simulates a Windows process-tree kill that fails to prove exit:
  verifies retained PID/unavailable state, refuses replacement spawn, then verifies
  the later confirmed exit transitions to stopped.

### Verification (Windows, repository state above)

```powershell
npm run test:desktop:platforms -- electron/aro-runtime-supervisor.test.ts
# 11 passed, exit 0
npm run typecheck
# exit 0 (renderer, Electron, E2E and builder config TypeScript checks)
npm exec -- eslint electron/aro-runtime-supervisor.ts electron/aro-runtime-supervisor.test.ts
# exit 0, 0 errors, 30 existing padding-line warnings
git diff --check
# exit 0
```

This closes only the supervisor's false-`stopped` reporting path. It does not prove
installed-app process-tree termination, pre-transition worker exclusion across all
launch paths, mixed-version worker rejection, or whole-operation transfer exclusion.
**Gate A still cannot authorize activation; Gate B and production migration remain
disabled.** No production profiles or credentials were used.

**Next exact work:** continue the Gate A launch/stop barrier for the exact profile
identity: prove positive exit and exclude racing starts before transition; unknown,
independent, or mixed-version workers must block. Then close/refuse remaining
alternate credential readers and whole-operation bulk/cross-runtime transfer paths.
Do not begin installed upgrade until the candidate and disposable Windows VM procedure
in the sections below are ready.

## SEC-01 Gate A boundary check — 2026-11-30

**SEC-01 OPEN. Gate A cannot yet authorize activation. Gate B and production migration
remain disabled; no installed upgrade was tested.** Branch `feat/aro-ui-audit-vs-claude-code`,
HEAD `b8f6d1772931dd93569fcc015f04c5755fb6ad80`. Starting 32 tracked modifications and
29 untracked files were preserved; the index and existing worktrees were not changed.

- `aro_cli/provider_key_legacy_policy.py`, `env_loader.py`, `config.py`,
  `profile_env_transaction.py`, `agent/secret_scope.py`, `agent/secret_sources/registry.py`,
  `tools/environments/local.py` and `tools/mcp_tool_config.py`: named-slot retirement now
  includes suffixed forms and runs after composed scope/admin and cooperating child overlays.
  Windows A→B→A evidence is in `tests/aro_cli/test_provider_key_managed_boundary.py`.
- `aro_cli/runtime_provider.py`, `runtime_provider_backends.py`, `auth.py`, `agent/credential_pool.py`,
  `agent/auxiliary_client.py`: guarded primary, resolution-time fallback, auxiliary direct/vision/cache
  and ambiguous pool paths. Managed OpenRouter uses the separately named key with its canonical
  endpoint. Tests exercise Anthropic and OpenRouter key selection, a fallback to Anthropic, and
  explicit Codex OAuth identity (not a live OAuth flow). `tui_gateway/protected_openai.py` builds
  its typed private-pipe capability directly; it does not pass an ordinary API-key string through
  the retired resolver. This is fixture-only delivery, not a production transport.
- `tools/transcription_cloud.py`, `tts_tool_openai.py`, `voice_live.py`, `tool_backend_helpers.py`,
  `delegate_tool_config.py`, `plugins/image_gen/openai`, `plugins/memory/mem0`, and
  `plugins/google_meet/process_manager.py` have targeted refusals. See
  `tests/tools/test_provider_key_managed_consumers.py` and the
  [per-path classifications](../../docs/security/public_release_security_audit.md#readerwriter-boundary-inventory--november-30-2026).
- `aro_cli/profiles.py` serializes tar export with the cooperating same-home migration through
  the existing dotenv lock. `tests/aro_cli/test_provider_key_profile_transfers.py` verifies the
  Windows lock during copy; `test_provider_key_migration.py` verifies the separate real contending
  writer, mixed EOL, BOM and unrelated bytes. This does not close ZIP/tree/rename/Desktop transfer
  races or cover `scripts/install.sh`, `setup-aro.sh`, `docker/stage2-hook.sh` or third-party writes.

**Next Gate A work:** Require both a stop-and-restart barrier and launch exclusion for the exact
profile identity before any production transition. An unknown or mixed-version worker must block
transition; no implementation proves that exclusion yet. Add whole-operation exclusion or an
enforceable refusal for bulk/cross-runtime transfers, then close or refuse the remaining alternate
credential stores, inherited SDK defaults, and plugin/installer paths from the audit. The native
fixture proves concurrent owned profiles, managed-empty after removal, restart and shutdown, but
not a worker already running before transition. The disk marker does not revoke a live SDK client.

### Windows verification (repository root, PowerShell)

```powershell
$py = "$env:TEMP/aro-sec01-test-dbb3560eec0f4c3bb41f9349eb1f1c82/Scripts/python.exe"
$env:HERMES_PYTHON = $py -replace '\\','/'
$bash = "$env:LOCALAPPDATA/Programs/Git/bin/bash.exe"
& $bash scripts/run_tests.sh -j 6 tests/aro_cli/test_provider_key_managed_boundary.py tests/tools/test_provider_key_managed_consumers.py tests/aro_cli/test_provider_key_profile_transfers.py tests/aro_cli/test_provider_key_migration.py tests/agent/test_env_loader_secret_sources.py tests/agent/test_protected_openai_http.py tests/tui_gateway/test_provider_key_pipe.py tests/agent/test_secret_scope.py tests/agent/test_auxiliary_client.py tests/agent/test_credential_pool.py tests/aro_cli/test_keyed_provider_credential_pool.py tests/tools/test_voice_client_config.py tests/tools/test_transcription_tools.py tests/tools/test_tool_backend_helpers.py tests/plugins/memory/test_mem0_backend.py tests/plugins/test_google_meet_realtime.py
# 494 passed, 2 POSIX skips, exit 0
& $bash scripts/run_tests.sh -j 4 tests/aro_cli/test_config.py tests/aro_cli/test_env_loader.py tests/aro_cli/test_relay_plugin_migrate.py tests/agent/test_secret_scope_env_cache.py
# 205 passed, 2 failed, exit 1: test_non_exec_near_misses_still_writable[git_config_parameters] and [ld_preload].
# Both failed on unchanged HEAD in the prior checkpoint; the 17 prior backup/profile failures were not rerun here.
$env:ARO_NATIVE_PROVIDER_PROMPT_TEST = '1'
$env:ARO_PROVIDER_PIPE_TEST_PYTHON = $py
node --test --test-concurrency=1 apps/desktop/electron/provider-key-vault.spec.mjs apps/desktop/electron/provider-key-entry.spec.mjs apps/desktop/scripts/provider-key-profile-identity.spec.mjs apps/desktop/scripts/provider-key-vault-files.spec.mjs apps/desktop/scripts/provider-key-prompt-build.spec.mjs apps/desktop/scripts/prepared-packaging-path-case.spec.mjs
# 23 passed including 6 real Windows fixtures, no skips, exit 0
npm --prefix apps/desktop run test:desktop:platforms -- electron/aro-migration.test.ts electron/profile-delete-routing.test.ts electron/aro-runtime-ipc.test.ts electron/aro-runtime-supervisor.test.ts electron/aro-stdio-rest-bridge.test.ts scripts/before-pack.test.mjs scripts/prepared-packaging.test.mjs
# 91 passed, exit 0
npm --prefix apps/desktop run check:lint
# Typecheck passed; full Desktop ESLint failed (196 errors, 823 warnings). This turn did not edit TypeScript.
Push-Location apps/desktop
npm exec -- eslint --quiet electron/aro-migration.ts electron/provider-key-vault.ts electron/provider-key-entry.ts electron/provider-key-pipe.ts
# Exit 0
Pop-Location
$ruff = Join-Path (Split-Path $py) 'ruff.exe'
$files = @(git diff --name-only -- '*.py') + @(git ls-files --others --exclude-standard -- '*.py')
& $ruff check --select F821 ($files | Where-Object { $_ -ne 'tui_gateway/server.py' })
# Exit 0; tui_gateway/server.py reports 75 on both current source and git show HEAD:tui_gateway/server.py via ruff stdin.
git diff --check
# Exit 0
```

## SEC-01 Gate A profile transfers and dotenv — 2026-11-30

**Open. Gate A partial; Gate B not started; installed upgrade blocked.** Same branch
and HEAD as below. Nothing staged, committed, installed, published or pushed. No production
profile, cloud setting, release setting, existing worktree, P0-1 or P0-2 was changed.

- Profile transfer refusal and local-only metadata: `aro_cli/provider_key_legacy_policy.py`,
  `profiles.py`, `backup.py`, `profile_distribution.py`, `agent_import.py`, and
  `apps/desktop/electron/aro-migration.ts`. Clone skips dangerous state from unmanaged
  copies and holds the source dotenv lock; managed clone/export and guarded restore paths
  refuse rather than strip unrelated data. Fresh tar/ZIP restores do not adopt foreign vault
  state. ZIP dotenv publication rechecks under the destination lock, including external members.
- Profile backfill, channel filtering and the two memory-plugin dotenv writers now participate
  in the lock: `aro_cli/profiles.py`, `profile_channels.py`, `profile_env_transaction.py`,
  `plugins/memory/mem0/_setup.py`, `plugins/memory/openviking/__init__.py`. Managed slots cannot
  be set by these writers; unrelated updates keep BOM, mixed EOL and neighboring bytes.
- External-secret application denies the revoked OpenAI name and suffixed aliases at
  publication and when reading cached profile snapshots: `agent/secret_sources/registry.py`,
  `aro_cli/env_loader.py`. This is not a policy for arbitrary alias values or already-live state.
- Regression changes: `tests/aro_cli/test_provider_key_profile_transfers.py`,
  `tests/agent/test_env_loader_secret_sources.py`, `tests/plugins/memory/test_openviking_provider.py`,
  `apps/desktop/electron/aro-migration.test.ts`. The existing cross-process migration/writer
  test was rerun. See the [current audit](../../docs/security/public_release_security_audit.md#readerwriter-boundary-inventory--november-30-2026)
  for the difference between tested enforcement, explicit refusals, and unresolved paths.

### Verification from the repo root (PowerShell)

```powershell
$py = "$env:TEMP/aro-sec01-test-dbb3560eec0f4c3bb41f9349eb1f1c82/Scripts/python.exe"
$env:HERMES_PYTHON = $py -replace '\\','/'
$bash = "$env:LOCALAPPDATA/Programs/Git/bin/bash.exe"
& $bash scripts/run_tests.sh -j 2 tests/aro_cli/test_provider_key_profile_transfers.py tests/aro_cli/test_provider_key_migration.py
# 9 passed, exit 0
& $bash scripts/run_tests.sh -j 5 tests/aro_cli/test_provider_key_profile_transfers.py tests/aro_cli/test_provider_key_migration.py tests/plugins/memory/test_mem0_setup.py tests/plugins/memory/test_openviking_provider.py tests/plugins/memory/test_openviking_optional_peer.py
# 123 passed, 2 host-gated skips, exit 0
& $bash scripts/run_tests.sh -j 4 tests/agent/test_env_loader_secret_sources.py tests/agent/test_env_loader_applied_homes.py tests/agent/test_command_secret_source.py tests/agent/test_secret_scope.py
# 63 passed, 10 POSIX-only skips, exit 0
& $bash scripts/run_tests.sh -j 6 tests/aro_cli/test_provider_key_profile_transfers.py tests/aro_cli/test_provider_key_migration.py tests/aro_cli/test_profile_clone_channels.py tests/aro_cli/test_profiles.py tests/aro_cli/test_backup.py tests/aro_cli/test_backup_all_profiles.py tests/aro_cli/test_backup_preflight.py tests/aro_cli/test_profile_export_credentials.py tests/aro_cli/test_profile_distribution.py tests/aro_cli/test_agent_import.py tests/agent/test_protected_openai_http.py tests/tui_gateway/test_provider_key_pipe.py
# 311 passed, 17 failed, 22 skipped, exit 1; failed case IDs reproduce on unchanged HEAD
& $bash scripts/run_tests.sh -j 4 tests/aro_cli/test_config.py tests/aro_cli/test_env_loader.py tests/aro_cli/test_relay_plugin_migrate.py tests/agent/test_secret_scope_env_cache.py
# 205 passed, 2 known Windows case-policy failures, exit 1; both reproduce on unchanged HEAD
$env:ARO_NATIVE_PROVIDER_PROMPT_TEST = '1'
$env:ARO_PROVIDER_PIPE_TEST_PYTHON = $py
node --test --test-concurrency=1 apps/desktop/electron/provider-key-vault.spec.mjs apps/desktop/electron/provider-key-entry.spec.mjs
# 6 real Windows Electron/Python tests passed, none skipped, exit 0
node --test apps/desktop/scripts/provider-key-profile-identity.spec.mjs apps/desktop/scripts/provider-key-vault-files.spec.mjs apps/desktop/scripts/provider-key-prompt-build.spec.mjs apps/desktop/scripts/prepared-packaging-path-case.spec.mjs
# 17 passed; exit 0 (before-pack.test.mjs is a Vitest file, not a Node test)
npm --prefix apps/desktop run test:desktop:platforms -- scripts/before-pack.test.mjs scripts/prepared-packaging.test.mjs
# 12 passed, exit 0
npm --prefix apps/desktop run test:desktop:platforms -- electron/aro-migration.test.ts electron/profile-delete-routing.test.ts electron/aro-runtime-ipc.test.ts electron/aro-runtime-supervisor.test.ts electron/aro-stdio-rest-bridge.test.ts
# 79 passed, exit 0
npm --prefix apps/desktop run typecheck
Push-Location apps/desktop
npm exec -- eslint electron/aro-migration.ts electron/provider-key-vault.ts electron/provider-key-entry.ts electron/provider-key-pipe.ts
Pop-Location
# typecheck and scoped lint exit 0
$src = (Get-Location).Path
$out = Join-Path $env:TEMP ('aro-sec01-desktop-' + [Guid]::NewGuid().ToString('N'))
node scripts/build/desktop.mjs --source $src --icons $src --stamp "$src/apps/desktop/build/install-stamp.json" --native-deps "$src/apps/desktop/build/native-deps" --out $out
# exit 0, local unsigned source bundle only, no installer/signing/launch
```

Baseline was a temporary `git archive --format=tar --output=<temp>/HEAD.tar HEAD` extraction,
not a worktree. The six shared backup/profile files gave **199 passed, 16 failed, 16 skipped**
on both HEAD and the initial patch. A second HEAD run of `test_profile_distribution.py`,
`test_agent_import.py`, and `test_config.py` gave **272 passed, 3 failed, 6 skipped**. The 19
baseline failed cases include the renamed-module preflight, native symlink privileges,
POSIX wrapper/mode assumptions, and the two known env-name cases. Raw test outputs remain
local in `aro-sec01-transfer-tests.log`, `aro-sec01-config-verify.log`, and the HEAD scratch
folder's `baseline.log` and `distribution-and-config-baseline.log`.

**Next exact work:** Make managed transitions exclusive against remaining bulk/legacy writers
and mixed-version processes. Introduce a runtime policy/epoch check before accepting a live
worker for a managed profile; test pre-transition workers, restart and post-removal using
synthetic credentials. Make direct/alternate credential resolvers and incompatible transports
refuse before dispatch, then wire normal Settings plus local worker broker together. Do not
start the installed Windows upgrade until a candidate with both paths and a disposable VM exist.

## SEC-01 ownership and writer coordination — 2026-11-30

**Open — do not activate migration yet.** Branch `feat/aro-ui-audit-vs-claude-code`,
HEAD `b8f6d1772931dd93569fcc015f04c5755fb6ad80`; pre-existing uncommitted work preserved,
nothing staged. P0-1 and P0-2 and the prunable registrations were not modified. No installed
upgrade, production profile, cloud, signing, publishing, or release changes.

- Sticky encrypted owner record and status-only vault API in
  `apps/desktop/electron/provider-key-vault.ts`; purge owns the marker in
  `provider-key-vault-files.mjs`. Real `provider-key-vault.spec.mjs` exercises removal,
  missing/corrupt metadata and ciphertext, older key-only state, profile identity, concurrent
  fixture workers, restart/shutdown, and unavailable secure storage. The renderer still has no new vault API.
- `aro_cli/profile_env_transaction.py`, `provider_key_legacy_policy.py`,
  `provider_key_migration.py`, `config.py`, `env_loader.py`, and `relay_plugin_migrate.py`
  implement coordinated core writes and the fixture-only legacy retirement transaction.
  `agent/secret_scope.py` filters the revoked slot from the shared readers. The legacy
  deny marker persists independently of the key. The Windows subprocess race regression in
  `tests/aro_cli/test_provider_key_migration.py` and `provider_key_migration_fixture.py`
  proves a competing writer cannot reintroduce the claimed slot through the core writer
  and still preserves unrelated byte content. It does not certify noncooperating writers.
- Updated `MASTER-ROADMAP.md`, `docs/architecture/0033-windows-provider-key-vault.md`,
  `docs/security/SECRETS_AND_CONFIGURATION.md`, and `docs/security/public_release_security_audit.md`.
  See the [boundary inventory](../../docs/security/public_release_security_audit.md#readerwriter-boundary-inventory--november-30-2026)
  for uncovered or partially protected paths. Normal Settings actions and worker binding
  remain off, not partially enabled. External edits, import/restore, independent writers,
  direct env reads, cached/alternate config and auth stores, and mixed-version processes
  are blockers for activation. Do not delete the marker or fall back as a recovery step.

### Latest verification commands

PowerShell from repo root (desktop commands run from `apps/desktop`):

```powershell
$py = "$env:TEMP/aro-sec01-test-dbb3560eec0f4c3bb41f9349eb1f1c82/Scripts/python.exe"
$env:HERMES_PYTHON = $py -replace '\\','/'
& "$env:LOCALAPPDATA/Programs/Git/bin/bash.exe" scripts/run_tests.sh -j 4 tests/agent/test_protected_openai_http.py tests/aro_cli/test_provider_key_migration.py tests/tui_gateway/test_provider_key_pipe.py tests/aro_cli/test_config.py tests/aro_cli/test_env_loader.py tests/aro_cli/test_relay_plugin_migrate.py tests/agent/test_secret_scope.py tests/agent/test_secret_scope_env_cache.py
# 253 passed, 2 failed; exit 1. All 7 migration tests passed.
$env:ARO_NATIVE_PROVIDER_PROMPT_TEST = '1'
$env:ARO_PROVIDER_PIPE_TEST_PYTHON = $py
node --test --test-concurrency=1 apps/desktop/electron/provider-key-vault.spec.mjs apps/desktop/electron/provider-key-entry.spec.mjs
# 6 passed; none skipped; exit 0
node --test apps/desktop/scripts/provider-key-profile-identity.spec.mjs apps/desktop/scripts/provider-key-vault-files.spec.mjs apps/desktop/scripts/provider-key-prompt-build.spec.mjs apps/desktop/scripts/prepared-packaging-path-case.spec.mjs
# 17 passed; exit 0, packaging helpers only
npm --prefix apps/desktop run test:desktop:platforms -- electron/profile-delete-routing.test.ts electron/aro-runtime-ipc.test.ts electron/aro-runtime-supervisor.test.ts electron/aro-stdio-rest-bridge.test.ts
# 70 passed; exit 0
# From apps/desktop:
npm run typecheck
npm exec -- eslint electron/provider-key-vault.ts electron/provider-key-entry.ts electron/provider-key-pipe.ts
# both exit 0
npm exec -- eslint electron/main.ts
# 6 existing errors. Rule IDs matched lint on git show HEAD:apps/desktop/electron/main.ts.
```

The two Python failures are Windows cases of `test_non_exec_near_misses_still_writable`:
`git_config_parameters` and `ld_preload`. Extracting and executing the unchanged HEAD
validator on real Windows reproduces both rejections; the tests expect POSIX-only case
behavior. Do not change the Windows deny policy to make these tests pass.

### Installed Windows upgrade — BLOCKED

There is no known candidate installer containing normal Settings/worker activation, and the
local installer has no verified isolation from this user's existing installation. Do not
run it against this user's profile. After the policy gates close:

1. Use a disposable Windows VM/snapshot with no production sign-in, network restricted to
   loopback, isolated install/user-data/profile locations, and verified prior/candidate
   local NSIS installer digests. Install the prior build per-user in the VM.
2. In the prior install create two named profiles and seed distinct synthetic keys plus
   BOM/CRLF, unrelated settings and comments. Verify the prior install is using those temp
   profiles; close all prior workers, then upgrade in place to the candidate installer.
3. Open normal Settings; verify configured/missing status without values; add, replace and
   remove using native UI. Inspect installed resources and attest the Aro-owned worker.
   Prove concurrent profile-auth digests, restart/shutdown invalidation and no plaintext
   fallback after deletion, damaged metadata, unavailable storage and profile recreation.
4. Inject a lost acknowledgment and a contending writer in the same install fixture. Check
   retry, unchanged unrelated bytes, rollback behavior, and scan temporary dotenv, auth,
   config, SQLite, logs, argv/env and renderer IPC for the synthetic values. Retain redacted
   output and build identities; do not call production providers or use production keys.

**Next action:** Fence profile import/restore, independent file writers and old live workers
under the same policy; audit direct-source bypasses and define ambiguous-marker recovery.
Then connect the authorized Settings CRUD and owned worker startup together and run the
installed-upgrade procedure. SEC-01 is not ready for sign-off.

## SEC-01 continuation — 2026-11-30

**Open.** Local checkout `E:/Projects/SamjuniorsProducts/Aro`, branch
`feat/aro-ui-audit-vs-claude-code`, HEAD
`b8f6d1772931dd93569fcc015f04c5755fb6ad80`. Preserve all uncommitted work.
No staged changes, commits, branch switches, remote actions, production configuration,
or cloud/release changes were made. P0-1 worktree is clean at `8f43336bd2`;
P0-2 remains at `72093dc6f7` with its two pre-existing
`apps/desktop/scripts/scan-artifact-secrets{,.test}.mjs` edits. The three missing,
prunable detached entries were not touched. The Orbit checkpoint belongs to a different
project key and was not changed.

Changes in the SEC-01 continuation (including verified carryover from the earlier pass):

- Desktop main and generic RPC guard: `apps/desktop/electron/main.ts`,
  `aro-runtime-ipc.ts`, `aro-runtime-ipc.test.ts` (same directory).
  Local profile deletion snapshots the directory ID before dispatch, stops the target's
  owned worker, routes the mutation away from that profile, and purges only on a matching
  success response. Generic renderer RPC cannot invoke the internal REST method;
  named worker starts must pass the deletion gate and find an existing profile home.
- Vault and wire: `apps/desktop/electron/provider-key-vault.ts`,
  `provider-key-vault-files.mjs`, `provider-key-vault-files.d.mts`, `provider-key-pipe.ts`.
  Reads/writes reject a stale profile binding and noncanonical vault directories. The
  private migration offer validates a bounded frame before invoking encrypted import;
  the acknowledgment contains only the correlated request ID and verified slot names.
- Migration: `aro_cli/provider_key_migration.py`,
  `tests/aro_cli/test_provider_key_migration.py`, `tests/aro_cli/provider_key_migration_fixture.py`.
  Python rejects stale replies, verifies exact bytes and file identity before replacement,
  and preserves the original on errors. The Electron/Python exchange is fixture-only.
- Native coverage: `apps/desktop/electron/provider-key-entry.spec.mjs`,
  `provider-key-vault.spec.mjs` (same directory), and
  `apps/desktop/scripts/provider-key-vault-files.spec.mjs`.
- Documentation: this handoff, `MASTER-ROADMAP.md`,
  `docs/architecture/0033-windows-provider-key-vault.md`, and
  `docs/security/public_release_security_audit.md`. Check `git status --short` for
  the rest of the preserved work, including untracked files.

### Verification (Windows, temporary profiles and synthetic keys only)

Commands from the repository root unless otherwise noted. `$py` was the isolated test
interpreter at `$env:TEMP/aro-sec01-test-dbb3560eec0f4c3bb41f9349eb1f1c82/Scripts/python.exe`.

```powershell
$env:ARO_NATIVE_PROVIDER_PROMPT_TEST = '1'
$env:ARO_PROVIDER_PIPE_TEST_PYTHON = $py
node --test --test-concurrency=1 apps/desktop/electron/provider-key-vault.spec.mjs apps/desktop/electron/provider-key-entry.spec.mjs
# 6 passed, 0 failed, 0 skipped; exit 0 (real Windows/Electron/Python)
node --test apps/desktop/scripts/provider-key-profile-identity.spec.mjs apps/desktop/scripts/provider-key-vault-files.spec.mjs apps/desktop/scripts/provider-key-prompt-build.spec.mjs apps/desktop/scripts/prepared-packaging-path-case.spec.mjs
# 17 passed, 0 failed, 0 skipped; exit 0
$env:HERMES_PYTHON = $py -replace '\\','/'
& "$env:LOCALAPPDATA/Programs/Git/bin/bash.exe" scripts/run_tests.sh -j 4 tests/agent/test_protected_openai_http.py tests/aro_cli/test_provider_key_migration.py tests/tui_gateway/test_provider_key_pipe.py
# 3 files, 10 passed, 0 failed; exit 0
# From apps/desktop:
npm run test:desktop:platforms -- electron/profile-delete-routing.test.ts electron/aro-runtime-ipc.test.ts electron/aro-runtime-supervisor.test.ts electron/aro-stdio-rest-bridge.test.ts
# 4 files, 70 passed; exit 0
npm run typecheck
# exit 0
npm exec -- eslint electron/aro-runtime-ipc.ts electron/aro-runtime-ipc.test.ts electron/provider-key-pipe.ts electron/provider-key-vault.ts electron/provider-key-entry.ts
# exit 0
npm exec -- eslint electron/main.ts
# six pre-existing errors, also reproduced on the HEAD version of the file
```

Prior local unsigned Windows `--dir` evidence only: the staged native prompt matched the
build output and was `NotSigned`. No installed upgrade, no production Settings CRUD, no
normal worker vault binding, and no production migration were verified or enabled. Routing
coverage does not simulate a packaged-window profile deletion. CLI/other-profile writers,
legacy read/reveal routes, provider aliases, compatibility transport, auxiliary credentials,
and orphan cleanup are still open concerns. Do not interpret the fixture as a release gate pass.

**Next exact action:** implement a durable state for a vault-managed slot, independent of
key presence, and enforce it in the real profile credential readers/writers and both Desktop
transports. Coordinate supported `.env` writers with the pre-dotenv transaction before
connecting the private migration exchange. Only then connect the status-only Settings
and worker key broker together and run an installed Windows upgrade with loopback fixtures.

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
## SEC-01 supervisor regression fixture correction — 2026-12-02

**Verified local test correction; SEC-01 remains OPEN.** The proposed start/stop race was re-audited against the live supervisor: `stopWorker()` installs `worker.stopPromise` synchronously, `startWorker()` rejects while it is present, and the existing regression `blocks a racing start until the in-flight stop has completed cleanup` already covers the exit-event window. No additional lifecycle code change was justified.

The newly added failed-shutdown regression initially failed because the shared fake child fixture exits successfully when stdin reaches EOF, so the test never reached the failed process-tree-kill branch. The test now removes only that fake `finish` listener to model a worker that ignores stdin EOF; production behavior was not changed in this slice.

### Verification (Windows)

```powershell
cd apps/desktop
npm run test:desktop:platforms -- electron/aro-runtime-supervisor.test.ts
# 12 passed, exit 0
npm run typecheck
# exit 0 (renderer, Electron, E2E and builder config TypeScript checks)
npm exec -- eslint electron/aro-runtime-supervisor.test.ts
# exit 0, 0 errors, 15 existing padding-line warnings in this file
git diff --check
# exit 0
```

Attempted the canonical Python runner using `bash scripts/run_tests.sh ...`; this Windows machine's `bash.exe` resolves to the Microsoft Store/WSL launcher and reports that no WSL distributions are installed. No Python tests were run, and WSL was not installed. Do not substitute bare pytest. Re-run the relevant Python tests through the repository runner once a supported Bash environment is available.

The per-profile supervisor barrier only coordinates workers created by this supervisor instance. It does **not** discover or exclude independent/pre-transition processes, prove exact profile ownership for arbitrary workers, or reject mixed-version workers. Those remain Gate A blockers. Gate A activation, Gate B, installed upgrade, and production migration remain disabled. No secrets or production profiles were used. No staging, commit, push, merge, install, or release occurred.

**Next exact work:** design and test a fail-closed exact-profile process ownership preflight for the credential transition: enumerate candidate processes, positively bind each to the canonical profile identity and supported worker version, and refuse transition on unknown, independent, ambiguous, or mixed-version processes. Do not kill unrelated processes or activate the gate; use synthetic fixtures and disposable test processes only.
## SEC-01 process-ownership preflight design — 2026-12-02

**Outcome: implementation BLOCKED at the architecture boundary; no unsafe process-scan shortcut added.** Source audit on the live Windows checkout confirms the production Desktop supervisor only owns children it spawned; worker specs bind `HERMES_HOME` but do not carry a stable profile identity or a versioned ownership handshake. The vault profile identity proves a directory, not a running process. The protected pipe and Python migration helper are dormant in normal startup; the migration helper has no production caller. The shared dotenv lock coordinates cooperating writers, not process readers or independent launchers.

A process-list census alone cannot close the race: a worker can launch after the scan, PID can be reused, and old/independent launchers may ignore an advisory lock. Unknown/inaccessible/mixed-version processes must block; never kill a process based only on executable name or command line.

Design and exact prerequisites: `docs/security/SEC-01-process-ownership-preflight-2026-12-02.md` (registered in DOCS-REGISTRY). Required architecture is one shared per-profile OS transition lease used by every supported worker launch and the exclusive migration coordinator, stable directory identity binding, process-handle/creation identity plus a versioned profile-bound handshake, re-enumeration while holding the lease, and an explicit old-runtime retirement/quiescence policy. Tests must include racing starts, legacy launchers, inaccessible/unknown processes, mixed versions, PID reuse and launch-during-scan in a disposable Windows VM.

No production code, credential data, process termination or migration was performed. Gate A remains inactive; Gate B, installed upgrade and production migration remain disabled. Existing dirty tree preserved. No stage/commit/push/merge/release/deploy.

## SEC-01 multiplexed-host lease boundary audit — 2026-12-02

Continued the process-ownership architecture audit. A single mutex keyed to the process launch home is insufficient: Aro supports multiplexed hosts that serve several profile homes and dynamically hot-add/unserve profiles. Verified source seams: `tui_gateway/launch_profile_policy.py::_servable_profile_homes()` / `activate_multi_profile_hosting_eagerly()`, `gateway/run_profile_reconcile.py::reconcile_served_profiles()` / `_apply_profile_changes()` / `_unserve_profile()`, and `gateway/run_adapters.py::_record_served_profiles()`. Hot-add currently starts adapters before the served set is recorded; teardown is asynchronous and releases scoped resources.

Updated `docs/security/SEC-01-process-ownership-preflight-2026-12-02.md` with the required per-stable-profile reader lease model: acquire all initial served-profile leases before credential-consuming startup; acquire on hot-add before adapter startup; stop admission and finish full teardown before releasing on unserve; migration obtains an exclusive lease after readers drain. Every process topology (Desktop direct stdio, CLI/TUI, serve/dashboard multiplexer and compatibility gateway) must participate. Legacy/nonparticipating processes block migration.

No implementation was attempted because the complete set of credential-consuming entrypoints and their earliest safe acquisition seams still needs an exhaustive inventory. No code, credentials, processes or profile state changed. SEC-01 remains OPEN; Gate A inactive; Gate B and production migration disabled. No commit/push/merge/release/deploy.
## SEC-01 credential-consumer entrypoint inventory — 2026-12-02

Continued source inventory across `aro_cli`, `agent`, `gateway`, `tui_gateway`, `tools` and Desktop Electron. Identified shared read/hydration surfaces: `agent/secret_scope.py::get_secret()`, `aro_cli/env_loader.py::load_hermes_dotenv()` (including external source hydration and process-global dotenv), `agent/credential_pool.py`, `agent/anthropic_credentials.py`, provider runtime/adapters and the parent-mediated provider-key pipe.

Identified runtime families and candidate earliest lease seams: Desktop direct worker; standalone CLI/TUI; gateway/dashboard/serve multiplexer; embedded API/web/auxiliary workers; background helpers/subprocesses. Crucial ordering finding: `tui_gateway/entry.py` imports `tui_gateway.server` before `main()`; server import can load dotenv/run credential helpers. The optional stdin pipe detachment occurs before that import, but the provider-key pipe is bound later, after startup work. A lease added only in `main()` or alongside pipe binding is too late. Parent must acquire the exact profile lease before spawn; a minimal child bootstrap must validate/join before importing the server.

Extended `docs/security/SEC-01-process-ownership-preflight-2026-12-02.md` with the first-pass entrypoint matrix, ownership classifications and six inventory completeness gaps. This is explicitly not yet exhaustive: installed console wrappers, all dotenv/source hydration callers, direct environment credential caches, child spawn inheritance/lifetime, multiplexed startup rollback and unsupported legacy readers still need closure.

No implementation changes, credential reads, process termination or profile mutations. Existing dirty tree preserved. SEC-01 remains OPEN; Gate A inactive; Gate B and production migration disabled. No stage/commit/push/merge/release/deploy.
## SEC-01 console entrypoint and dotenv seam follow-up — 2026-12-02

Additional source audit identified the installed script targets in `pyproject.toml`: `aro`→`aro_cli.main:main`, `hermes`→`hermes_cli.main:main`, `aro-agent`/`hermes-agent`→`agent.legacy_cli:main`, and `aro-acp`/`hermes-acp`→`acp_adapter.entry:main`. These compatibility/legacy entrypoints must not bypass the future minimal lease bootstrap. Verified dotenv/hydration sites include `aro_cli/main.py` (~709), import-time `tui_gateway/server.py` (~53), `gateway/run.py` (~1575/1585 and served-profile hydration ~1810), plus doctor/dump/MCP/plugins/web-server-profile/compute-host/model-switch/browser/MCP lifecycle callsites. Desktop `main.ts` constructs the isolated profile environment but currently returns only command/cwd/env; no lease descriptor or parent lease acquisition is present.

Extended the SEC-01 design doc with the concrete console-script map and dotenv callsites. A lease around dotenv alone is insufficient because provider clients/cached credentials can outlive hydration; the reader lease must cover the process/profile runtime and any child retaining credential access. Remaining task is to trace each console wrapper's import graph, classify every hydration callsite as standalone vs embedded/admin, and map credential-bearing child lifetime before selecting the common bootstrap API.

No code, profile state, process or credential was changed. SEC-01 OPEN; Gate A inactive; Gate B and migration disabled. No commit/push/merge/release/deploy.
## SEC-01 canonical bootstrap/import-order audit — 2026-12-02

Further traced installed entrypoint import order and found an existing stdlib-only common bootstrap: `aro_bootstrap.py` (`hermes_bootstrap.py` compatibility facade). It is a candidate location for a minimal registration/control-channel primitive, but it is not currently a lease manager and cannot safely guess the resolved profile set from `HERMES_HOME` alone.

Concrete timing constraints: `aro_cli.main` imports bootstrap first but later imports a large graph before `load_hermes_dotenv` (~709); `agent.legacy_cli` imports `run_agent` after argument parsing, and `run_agent.py` hydrates dotenv at module import (~123); ACP hydrates via `_load_env()` in its runtime path; `tui_gateway.entry` imports `tui_gateway.server` before `main()` and server loads dotenv at import (~53); `gateway.run` loads launch-home dotenv at module import (~1575/1585), before `GatewayRunner.run()` activates multiplex secret scope (~1883). `set_multiplex_active` is a context/isolation guard, not a cross-process lease.

Design doc now records why a single early lease guessed from launch `HERMES_HOME` is unsafe, and the likely two-stage bootstrap/register then exact-profile-set lease upgrade contract. There must be no credential read in the gap. Active-profile resolution, multi-profile enumeration timing and direct `run_agent` import graph still require exhaustive tracing before implementation.

No code or runtime behavior changed. SEC-01 remains OPEN; Gate A inactive; Gate B/production migration disabled. Existing dirty tree preserved; no process/credential/profile mutation; no commit/push/merge/release/deploy.
## SEC-01 profile-set resolution ordering follow-up — 2026-12-02

Traced `tui_gateway.launch_profile_policy._servable_profile_homes()` to `profiles_to_serve(multiplex=True, include_standalone=True, include_parked=True)` plus servable-identity filtering. This authoritative profile set requires normal profile modules and must not be duplicated in the stdlib bootstrap. `gateway.run` hydrates launch-home `.env` at module import; only later does `load_gateway_config_for_runner()` resolve multiplex mode and flip `secret_scope`, and `GatewayRunner` subsequently starts secondary adapters from `_multiplex_profile_homes(config)`. TUI server similarly hydrates launch-home dotenv at import and only activates multiplex scope when registering a secondary profile.

Design doc now records the concrete ordering conflict: the complete served-profile lease set must be secured before import-time credential hydration, but current authoritative profile enumeration/config resolution happens later. The future protocol needs a safe preflight enumeration without secret hydration and an atomic upgrade/validation before any credential read, or legacy gateway startup remains a hard migration blocker. Existing runtime locks, profile env transaction and `set_multiplex_active` are not substitutes.

No code changes. SEC-01 OPEN; Gate A inactive; Gate B/production migration disabled. No credential/profile access, process termination, commit/push/merge/release/deploy.
## SEC-01 inventory closure & Python test verification — 2026-12-03

Closed all six inventory completeness gaps and import-order/bootstrap traces in `docs/security/SEC-01-process-ownership-preflight-2026-12-02.md` (keeping Gate A inactive, Gate B and production migration disabled).

- **Entrypoint & import-order proof:** Verified module-import-time `load_hermes_dotenv()` in `aro_cli/main.py:709`, `tui_gateway/server.py:53`, `gateway/run.py:1575`, `run_agent.py:123`, `cli.py:338`, and `aro_cli/doctor.py:20`; verified `aro_cli/subcommands/*.py` (62 modules imported before `_apply_profile_override()`) have zero top-level imports of config/env/auth/runtime modules. Found two concrete gaps: (1) `hermes_cli/main.py` omits `import hermes_bootstrap` (3 failures in `tests/test_hermes_bootstrap.py`); (2) `aro_cli/update_cmd_windows.py:253-256` (`_hermes_holder_subcommand`) matches `aro_cli.main`/`hermes`/`hermes.exe` only and misses `hermes_cli.main` and `aro`/`aro.exe` (5 failures in `tests/aro_cli/test_process_identity_canonical_matchers.py`).
- **Dotenv, direct readers & caches:** Mapped all runtime `load_hermes_dotenv` / `hydrate_profile_secret_sources` callers; flagged direct `os.getenv` bypasses (`aro_cli/cli_init_mixin.py:191-197`, `aro_cli/models.py:1309,1460,1502-1504`, `agent/bedrock_adapter.py:212`, `aro_cli/runtime_provider_backends.py:238`, `agent/vertex_adapter.py:129`), direct `OpenAI(...)` callers (`tools/tts_streaming.py:270`, `agent/video_gen_provider.py:245`), and long-lived caches (`auxiliary_client._client_cache`, `AIAgent` client slots + gateway `_agent_cache`, `launch_profile_policy._snapshot`, `env_loader` per-home snapshots).
- **Spawns, multiplex & exclusions:** Mapped Desktop spawns (`tui_gateway.entry`, `hermes serve`/`dashboard`, SSH remote, `aro_bridge.daemon` inheriting `process.env`), `tui_gateway.compute_host` (`host_supervisor.py:331` passing `os.environ` + `inherit_credentials=True`), `gateway`/`web_server` startup/hot-add/unserve boundaries, and non-participating migration blockers. Added the testable two-stage bootstrap & per-stable-profile lease contract to `docs/security/SEC-01-process-ownership-preflight-2026-12-02.md`.
- **Orbit status:** Orbit MCP/CLI is unavailable in this session; `.orbit/STATE.md` remains an older `2026-11-18` UI-standardization checkpoint (`M-UI-STANDARDIZATION`) and was left unchanged.

### Verification (Windows, Git Bash + `.cache/stt-test-env`)

```powershell
$env:HERMES_PYTHON = "F:/Projects/SamjuniorsProducts/Aro/.cache/stt-test-env/Scripts/python.exe"
& "C:\Program Files\Git\bin\bash.exe" scripts/run_tests.sh -j 6 tests/aro_cli/test_provider_key_managed_boundary.py tests/tools/test_provider_key_managed_consumers.py tests/aro_cli/test_provider_key_profile_transfers.py tests/aro_cli/test_provider_key_migration.py tests/agent/test_env_loader_secret_sources.py tests/agent/test_protected_openai_http.py tests/tui_gateway/test_provider_key_pipe.py tests/agent/test_secret_scope.py tests/agent/test_auxiliary_client.py tests/agent/test_credential_pool.py tests/aro_cli/test_keyed_provider_credential_pool.py tests/tools/test_voice_client_config.py tests/tools/test_transcription_tools.py tests/tools/test_tool_backend_helpers.py tests/plugins/memory/test_mem0_backend.py tests/plugins/test_google_meet_realtime.py
# 16 files: 494 passed, 0 failed, 2 POSIX skips; exit 0

& "C:\Program Files\Git\bin\bash.exe" scripts/run_tests.sh -j 4 tests/aro_cli/test_config.py tests/aro_cli/test_env_loader.py tests/aro_cli/test_relay_plugin_migrate.py tests/agent/test_secret_scope_env_cache.py
# 4 files: 205 passed, 2 failed (same known Windows case-policy tests in test_config.py); exit 1

& "C:\Program Files\Git\bin\bash.exe" scripts/run_tests.sh -j 6 tests/test_hermes_bootstrap.py tests/aro_cli/test_process_identity.py tests/aro_cli/test_process_identity_canonical_matchers.py tests/tui_gateway/test_compute_host_borrowed_lease.py tests/tui_gateway/test_compute_host_routed_secret_hydration.py tests/gateway/test_launch_profile_scope_fallback.py tests/gateway/test_startup_launch_profile_hooks_scope.py tests/acp_adapter/test_entry.py
# 8 files: 76 passed, 9 failed (5 in test_process_identity_canonical_matchers.py on hermes_cli.main, 3 in test_hermes_bootstrap.py on hermes_cli/main.py, 1 in test_process_identity.py POSIX fsdecode on Windows), 7 skipped, 1 collection error (test_entry.py missing optional 'acp' package); exit 1

npm --prefix apps/desktop run test:desktop:platforms -- electron/aro-runtime-supervisor.test.ts
# 12 passed; exit 0
```

**Next exact work:** Fix the two pre-lease foundation gaps (`aro_cli/update_cmd_windows.py` `_hermes_holder_subcommand` recognizing `hermes_cli.main`/`aro`/`aro.exe`, and `hermes_cli/main.py` bootstrap ordering), remove import-time `load_hermes_dotenv()` calls across the 6 entrypoint modules, and implement/test the two-stage stdlib bootstrap + per-stable-profile reader lease (without activating Gate A/Gate B).

## Orbit-Core install & SEC-01 pre-lease foundation fixes — 2026-12-03

- **Orbit-Core (`0.33.1`) machine install & verification:** Cloned `https://github.com/samjuniors/Orbit-Core.git` (`v0.33.1`), initialized 0-byte `C:\Users\Sumit\.gemini\config\mcp_config.json` to `{"mcpServers": {}}`, and installed `--scope machine --hosts auto --install` (`107` files, exit `0`). Verified `orbit.cmd status` (`0.33.1`), `orbit.cmd doctor --project "F:\Projects\SamjuniorsProducts\Aro"` (`runtime_exists: true`, Antigravity/Codex/Claude configs present, live host connection `NOT_VERIFIED` until host restart), and stdio `initialize` + `tools/list` on `orbit_mcp.py` (`orbit-native-local` `0.33.1`, exit `0`).
- **Bootstrap & compatibility facade fixes:** Added `hermes_bootstrap` guard before `from aro_cli.main import main` in `hermes_cli/main.py:3-7`, plus sibling fallback loading in `hermes_cli/__init__.py:15-28` and `hermes_bootstrap.py:6-12` when pre-PM/pre-rebrand editable finders hide `aro_cli` / `aro_bootstrap` prior to `harden_import_path()`.
- **Canonical holder/control-plane matcher parity:** Updated `aro_cli/update_cmd_windows.py` (`_detect_venv_python_processes`, `_hermes_holder_subcommand`, `_looks_like_desktop_control_plane` via shared `_ENTRY_MODULE_SUFFIXES`, `_ENTRY_SCRIPT_SUFFIXES`, `_ENTRY_BIN_NAMES`, `_has_module_entry_token`) to recognize both `aro_cli.main`/`aro`/`aro.exe` and `hermes_cli.main`/`hermes`/`hermes.exe`; added `aro`/`aro.exe`/`aro_cli.main` parity rows in `tests/aro_cli/test_process_identity_canonical_matchers.py`.
- **Verification (after final edit):**
  - `scripts/run_tests.sh -j 4 tests/test_hermes_bootstrap.py tests/aro_cli/test_process_identity_canonical_matchers.py tests/tui_gateway/test_compute_host_borrowed_lease.py tests/tui_gateway/test_compute_host_routed_secret_hydration.py tests/gateway/test_launch_profile_scope_fallback.py tests/gateway/test_startup_launch_profile_hooks_scope.py` → `66 passed, 0 failed, 5 skipped (platforms('linux') on win32), exit 0`.
  - `scripts/check_profile_scope_patterns.py --files aro_cli/update_cmd_windows.py hermes_cli/main.py hermes_cli/__init__.py hermes_bootstrap.py` → `0 findings, exit 0`.
- **ADR gate (`PROGRAM.md §12`) before continuing:** Removing import-time `load_hermes_dotenv()` across `aro_cli/main.py:709`, `tui_gateway/server.py:53`, `gateway/run.py:1575`, `run_agent.py:123`, `cli.py:338`, and `aro_cli/doctor.py:20` and introducing `SEC01_LEASE_PROTO=1` / OS per-stable-profile reader leases modifies core Hermes/Aro Python startup behavior (`docs/adr/` stops at `0030`; Gate A/Gate B remain disabled). Stopped at the ADR approval boundary before modifying core Python startup/dotenv hooks.

## SEC-01 ADR-0031 two-stage bootstrap, deferred dotenv & profile lease foundation — 2026-12-03

- **ADR & registry (`OK START` approved):** Authored [docs/adr/0031-sec01-two-stage-bootstrap-and-profile-lease.md](../../docs/adr/0031-sec01-two-stage-bootstrap-and-profile-lease.md) and registered in `.agent/aro-program/DECISIONS.md` and `.agent/aro-program/DOCS-REGISTRY.md` (**Gate A stays INACTIVE, Gate B and production migration remain DISABLED**).
- **Stage 1 & shared OS profile lease:** Added `SEC01_LEASE_PROTOCOL_VERSION = "1"` (`SEC01_LEASE_PROTO=1`) in `aro_bootstrap.py`. Added `aro_cli/profile_lease.py` providing canonical Windows/POSIX directory identity (`canonical_profile_identity`), non-blocking shared/exclusive OS file locks on `.profile-reader.lock` (`acquire_profile_reader_lease`, `acquire_profile_reader_leases`, `release_profile_reader_lease`, `exclusive_profile_lease`, `ensure_profile_lease_and_dotenv`), and `atexit` cleanup.
- **Deferred import-time dotenv & hidden import-time secret readers:** Removed top-level `load_hermes_dotenv()` across all 6 entrypoints (`aro_cli/main.py`, `aro_cli/doctor.py`, `tui_gateway/server.py`, `gateway/run.py`, `run_agent.py`, `cli.py`) into Stage 2 lease-then-hydrate hooks (`_ensure_cli_runtime_bootstrapped`, `run_doctor`, `ensure_launch_env_loaded`, `_ensure_gateway_launch_env_loaded`, `ensure_agent_env_loaded`, `_ensure_cli_runtime_initialized`). Also fixed hidden import-time secret/dotenv readers uncovered by the spy suite: `plugins/model-providers/router/__init__.py` (`RouterProfile.base_url=ROUTER_DEFAULT_BASE_URL`), `gateway/run.py` (`warn_deprecated_cwd_env_vars()` deferred), and `aro_cli/commands_completion.py` (lazy `COMMANDS`).
- **Multiplex, compute host, direct-reader & bridge boundaries:** Wired reader-lease acquisition & ordered release (`evict_cached_clients_for_home` + `release_profile_reader_lease` in `finally` after `release_profile_log_handlers`) across `tui_gateway/server.py`, `aro_cli/web_server.py`, `gateway/run.py`, `gateway/run_profile_reconcile.py`, `tui_gateway/compute_host.py`, and `agent/auxiliary_client.py`. Routed `aro_cli/cli_init_mixin.py` and `aro_cli/models.py` through `agent.secret_scope.get_secret`, and scrubbed ambient provider keys from `apps/desktop/electron/aro-ipc.ts` (`scrubBridgeDaemonEnv`).
- **Verification (after final edits):**
  - `scripts/run_tests.sh -j 6` across 11 Python test files (including new `tests/aro_cli/test_sec01_bootstrap_and_leases.py`): **`183 passed, 0 failed, 7 skipped` (`platforms('linux')` on `win32`), `exit 0`**.
  - `npm --prefix apps/desktop run test:desktop:platforms -- electron/aro-ipc.test.ts electron/aro-runtime-supervisor.test.ts`: **`22 passed` (10 + 12), `exit 0`**.
  - `scripts/check_profile_scope_patterns.py --files ...`: `0` new findings in edited sections (`11` pre-existing advisories in surrounding files).
  - Note: `npm --prefix apps/desktop run typecheck` failed `exit 1` only on pre-existing unresolved `@hermes/shared/*` imports (`src/themes/*`, `src/app/settings/billing/*`, `electron/local-skin.ts`), with 0 errors in `aro-ipc.ts`/`aro-ipc.test.ts`.
- **Next exact work:** Wire/test `acp_adapter.entry` / VM process-census & legacy retirement-quiescence contract tests (with disposable Windows VM), plus `tools/tts_streaming.py` / `agent/video_gen_provider.py` managed-slot policy, before any Gate A readiness evaluation (Gate A/B remain OFF).

### SEC-01 Process Preflight & Gate A (A1–A3) Closure — 2026-12-03

- **Changes landed (Gate A / Gate B remain INACTIVE in product code):**
  - **OS-locked reader lease claims & PEB export:** `aro_bootstrap.py` exports `SEC01_LEASE_PROTO` to Windows PEB via `SetEnvironmentVariableW`; `aro_cli/profile_lease.py` maintains OS-locked `<home>/.profile-reader-claims/<pid>.json` with actual OS `exe` (`psutil.Process().exe()` / `sys._base_executable`) + `verify_process_lease_claim()` + `profile_reader_lease_scope()`; `aro_cli/provider_key_legacy_policy.py` excludes `.profile-reader.lock`/`.profile-reader-claims`.
  - **Fail-closed process preflight (`aro_cli/provider_key_transition_preflight.py`):** implements `preflight_profile_transition`, `exclusive_profile_transition` (exact-profile census, kernel virtual exemption, Windows venv trampoline resolution, profile-local holder checks, post-lease re-enumeration), and `migrate_legacy_provider_keys_exclusive` (`aro_cli/provider_key_migration.py`).
  - **A1 transfer lease closure:** `profiles.py` (`create_profile`, `export_profile`), `profile_distribution.py` (`install_distribution`, `update_distribution`), `agent_import.py` (`import_agent_command`), `agent_import_sync.py` (`sync_imported_agents`), and `backup.py` (`run_backup`, `run_import` post-validation extract, `create_quick_snapshot`, `restore_quick_snapshot`, `_write_full_zip_backup`) hold `profile_reader_lease_scope`; `apps/desktop/electron/aro-migration.ts` excludes lease artifacts and refuses when `.profile-reader-claims` is non-empty.
  - **A2/A3 diagnostic/lifecycle fencing:** `dump.py`, `doctor_live.py`, `doctor_config.py`, `setup_tts.py`, and `status.py` fence retired `OPENAI_API_KEY` / `OPENAI_BASE_URL` reads; `dump.py` & `doctor_live.py` use `get_secret_str` and `ensure_profile_lease_and_dotenv`.
- **Verification (post-final-edit):**
  - `scripts/run_tests.sh -j 6` (12-file SEC-01 suite): **`174 passed, 0 failed, 11 skipped` (macOS skips on `win32`), `exit 0`**.
  - `scripts/run_tests.sh -j 2` (`test_provider_key_gate_a_closure.py` + `test_backup.py`): Gate A closure **`3 passed`**; `test_backup.py` **`78 passed, 5 failed, 11 skipped, 1 error`** (all 4 `TestImport` damaged-archive cases pass; remaining 5 failures + 1 error are pre-existing Windows baseline: `.local/bin/valid`, `/` in `kanban.db` check, CRLF, `0o600`, Python 3.14 `_ensure_current_event_loop` teardown).
  - `node apps/desktop/electron/provider-key-vault.spec.mjs`: **`5 pass, 0 fail` (`exit 0`)**.
  - `npm --prefix apps/desktop run test:desktop:platforms -- electron/aro-migration.test.ts electron/aro-runtime-supervisor.test.ts electron/aro-runtime-ipc.test.ts`: **`23 passed` (`10 + 12 + 1`, `exit 0`)**.
  - `ruff check --no-cache` (all 17 modified/new SEC-01 Python files) + `git diff --check`: **`exit 0`**; `check_profile_scope_patterns.py`: **`0` new findings** (`7` pre-existing advisories in `profiles.py` / `agent_import.py`).
  - `node apps/desktop/electron/provider-key-entry.spec.mjs`: **`failed` (`native driver failed at Save key: 3762504530`)** in non-interactive run — requires interactive unlocked Windows desktop verification.
- **Pause point:** Paused at **Gate A** per founder directive; Gate B (`main.ts` Settings CRUD & worker broker) remains disabled until Gate A sign-off.

### SEC-01 Gate B Implementation & Verification (Milestone 2) — 2026-12-03

- **Changes landed (after Gate A approval):**
  - **Python readiness, catalog & exclusive migration entrypoint:** Added `has_protected_openai_key()` in `tui_gateway/protected_openai.py`, integrated protected-vault checks into `aro_cli/main.py` (`_has_any_provider_configured`), `aro_cli/model_switch_providers.py` (`_has_builtin_env_or_vault`), and `aro_cli/web_routers/config_env.py` (`/api/env` `vault_managed` + non-secret `is_set`), added `retire_legacy_openai_slot_exclusive()` + `auth.json` pool cleanup in `aro_cli/provider_key_migration.py`, and created Stage-1 bootstrap-clean `aro_cli/provider_key_migrate_entry.py` (with Chromium helper PID expansion for Electron's own process tree).
  - **Electron worker broker & status-only IPC:** Created `apps/desktop/electron/provider-key-broker.ts` (`resolveProviderKeyHelperPath`, `prepareWindowsWorkerProviderVault`, pre-dotenv `runProviderKeyMigrationCoordinator`), `apps/desktop/electron/provider-key-ipc.ts` (`aro:provider-key:{status,prompt-set,remove}`), and wired `aroRuntimeSupervisor.resolveWorkerSpec` + IPC + preload/types (`main.ts`, `preload.ts`, `src/global.d.ts`).
  - **Desktop Settings & Onboarding status-only UI:** Added `apps/desktop/src/app/settings/windows-provider-vault.tsx` (`useWindowsProviderVault`, `WindowsVaultKeyControl`) and integrated it cleanly across `credential-key-ui.tsx`, `env-credentials.tsx`, `model-settings.tsx`, `components/onboarding/index.tsx`, and `store/onboarding.ts` (preserving all non-Windows, non-OpenAI, and remote flows).
  - **New automated tests:** `tests/aro_cli/test_provider_key_gate_b.py`, `apps/desktop/electron/provider-key-broker.test.ts`, `apps/desktop/electron/provider-key-gate-b.spec.mjs`, and `apps/desktop/src/app/settings/windows-provider-vault.test.tsx`.
- **Verification (post-final-edit):**
  - `scripts/run_tests.sh -j 6` (15-file SEC-01 + Gate B suite): **`182 passed, 0 failed, 11 skipped` (macOS skips on `win32`), `exit 0`**.
  - `node --test --test-concurrency=1 apps/desktop/electron/provider-key-vault.spec.mjs apps/desktop/electron/provider-key-gate-b.spec.mjs apps/desktop/scripts/provider-key-prompt-build.spec.mjs`: **`14 passed, 0 failed` (`exit 0`)**.
  - `npm --prefix apps/desktop run test:desktop:platforms -- electron/provider-key-broker.test.ts electron/aro-migration.test.ts electron/aro-runtime-supervisor.test.ts electron/aro-runtime-ipc.test.ts`: **`26 passed` (4 files, `exit 0`)**.
  - `npm --prefix apps/desktop run test:ui -- src/app/settings/windows-provider-vault.test.tsx src/app/settings/providers-settings.test.tsx src/app/settings/keys-settings.test.tsx src/app/settings/model-settings.test.tsx`: **`61 passed` (4 files, `exit 0`)**.
  - `check_profile_scope_patterns.py` (`0` findings), `ruff check --no-cache` (`All checks passed!`), `eslint` on Gate B TS/TSX modules (`0` errors, `5` minor blank-line warnings), `tsc -p apps/desktop/tsconfig.electron.json --noEmit` (`0` errors in modified files; pre-existing `@hermes/shared/skin` error in `local-skin.ts`).
- **Next exact work (Milestone 3):** Interactive unlocked desktop run of `provider-key-entry.spec.mjs`, package Windows NSIS installer candidate (`dist:win:exe` / `before-pack.mjs`), and run the disposable Windows VM installed-app upgrade & forensic scan.
