# Public release security audit

## SEC-01 — Windows provider-key storage (P1; open)

**SEC-01 remains open.** Normal Windows Desktop Settings and worker startup do not
use the vault yet. No production profile was migrated. The only packaging evidence is a
previous local unsigned Windows `--dir` build: the staged `resources/provider-key-prompt.exe`
matched the build output and was `NotSigned`. No installed upgrade was run.

Windows verification on November 30, 2026 used temporary profiles and synthetic keys:

- Real Electron/Node fixture: 6 passed, none skipped. Covered DPAPI and unavailable
  storage, native masked entry/replacement/cancellation, stale profile bindings, and two
  concurrent protected OpenAI Chat Completions workers using loopback. A removed key
  failed closed despite the fixture's legacy value and configured fallback.
- The same harness verified pre-dotenv migration in an owned Python fixture. It kept
  the original `.env` on a conflicting or corrupt vault record and on a lost acknowledgment.
  A retry kept unrelated bytes unchanged and produced no plaintext backup. This is not
  production startup integration.
- Focused Windows routing/IPC tests: 70 passed. Node identity, file cleanup, and packaging
  helpers: 17 passed. Python protection, pipe, and migration: 10 passed. Desktop typecheck
  and focused credential-module lint passed; full-file main lint still has six existing
  errors, confirmed on HEAD. Exact commands are in the [handoff](../../.agent/aro-program/HANDOFF.md#sec-01-continuation--2026-11-30).

The vault namespace uses the canonical Windows directory identity. Desktop now prepares a
purge for the captured local identity and runs it only after a successful deletion response
with the matching path and a changed or absent directory. Tests cover old identity removal
without touching a recreated directory or a different profile's ciphertext. The hook is
not a global CLI deletion or orphan cleanup mechanism.

The primary write path is Desktop provider setup/settings → `PUT /api/env` →
`aro_cli.credential_lifecycle.save_provider_env_credential` →
`aro_cli.config.save_env_value`, which writes the raw value to a profile's `.env`. The local
stdio mode serves this REST handler in the Python worker; choosing stdio instead of HTTP
alone does not change storage. Configured values are normally masked in listings, but the
legacy explicit reveal path reads the raw value from `.env`.

### Reader/writer boundary inventory — November 30, 2026

This source audit groups call sites by authority; it does not certify dynamic or installed
coverage. Search from the repository root (paths only, never production credential values):

```powershell
rg -l --hidden -g '!.git/**' -g '!.claude/**' -g '!**/node_modules/**' -g '!**/release/**' '\bOPENAI_API_KEY\b|dotenv_values\(|load_dotenv\(|save_env_value\(|remove_env_value\('
rg -l 'env_path\.write|env_file\.write|_write_env_lines\(|_sanitize_env_file_if_needed|copyFileSync|dotenv_values' aro_cli agent apps/desktop/electron plugins scripts docker
```

| Gate / path | Classification | Enforcement and limit |
| --- | --- | --- |
| A1: Named clone/clone-all, tar export, same-path create (`profiles.py`) | Protected & leased for managed and ordinary profiles | A marked source cannot be cloned or exported; a marked destination cannot be replaced by `create_profile`. `create_profile` (clone), `export_profile`, and tar copy hold `profile_reader_lease_scope` (backing OS-locked `.profile-reader-claims/<pid>.json` alongside `.profile-reader.lock`) and exclude `.profile-reader*`/vault metadata. Fresh tar import rejects foreign vault metadata. |
| A1: Full/automatic ZIP backup and restore, quick snapshot/rollback (`backup.py`, `backup_restore.py`) | Protected & leased; manual/baseline limits noted | Managed trees refuse full archive export/restore and quick snapshot/rollback. `run_backup`, `run_import` (at extraction), `create_quick_snapshot`, `restore_quick_snapshot`, and `_write_full_zip_backup` acquire whole-operation `profile_reader_lease_scope` via `_lease_profile_tree`, excluding concurrent exclusive transition (`exclusive_profile_transition`). Pre-existing snapshots/backups may hold legacy plaintext; `test_backup.py` retains 5 pre-existing Windows baseline failures + 1 Python 3.14 teardown error (`78 passed`) and `test_backup_preflight.py` fails on pre-existing `hermes_cli/backup_sqlite.py` path. |
| A1: Distribution install/update, `import-agent` and sync command | Protected & leased | `install_distribution`, `update_distribution`, `import_agent_command`, and `sync_imported_agents` refuse managed targets, exclude vault/lease metadata, and hold `profile_reader_lease_scope` across the operation (`test_provider_key_gate_a_closure.py`, `test_agent_import.py`). |
| A1: Desktop `aro-migration.ts` legacy directory copy | Refusal & claim-dir precheck | Excludes `.profile-reader.lock` and `.profile-reader-claims`, and refuses legacy directory copy before copying if the profile is managed or has non-empty `.profile-reader-claims` (`aro-migration.test.ts` `10/10` passed). `aro-migration.ts` does not itself hold OS kernel locks; Gate B Python transition retains sole migration authority. |
| A1: Local Desktop delete, rename, directory replacement | Partly protected and tested | The confirmed-delete hook purges only the captured old identity; vault-file tests cover rename and recreation. Offline/CLI deletion, orphan recovery, and installed transport-switch lifecycle remain unverified. |
| A2: Desktop/Dashboard Env, onboarding and CLI setup/config/auth; REST Tools/MCP/messaging/memory | Shared dotenv writer protected and tested; Gate B UI pending | `config.save_env_value`/`remove_env_value`, `credential_lifecycle.py` (`save`/`remove`), and relay migration hold the profile lock and deny retired `OPENAI_API_KEY`. Reveal is filtered through `load_env`. Normal Desktop Settings status/entry/remove and onboarding remain gated until Gate B. |
| A2: Profile dotenv backfill and channel scrubbing; mem0/OpenViking setup | Protected and tested | These file paths share the OS lock and consult retirement policy. A managed home is skipped by backfill; a managed default cannot donate its dotenv. Tests cover channel cleanup and unrelated plugin writes preserving BOM, mixed line endings and neighboring bytes. |
| A2: Shell installers, Docker, update/repair and independent writers | Unsupported and blocking | `scripts/install.sh` seeds profile dotenv, `setup-aro.sh` seeds a project dotenv, and `docker/stage2-hook.sh` edits dotenv outside the Python transaction. Older installers, raw filesystem/Shell writes, unreviewed normalizers and arbitrary third-party plugins can neither be serialized nor certified by the reader deny. Do not point those paths at a profile eligible for transition. |
| A3: Shared dotenv, external-secret registry, local and MCP stdio child env | Protected and tested for named slots only | `agent/secret_scope.py`, `aro_cli/env_loader.py`, `agent/secret_sources/registry.py`, `tools/environments/local.py`, and `tools/mcp_tool_config.py` deny `OPENAI_API_KEY` and its case-insensitive suffixed forms after the applicable scope/child overlays. The Windows A→B→A test uses an administrator overlay, inherited values and child overrides. Arbitrary names/values, independent processes, external fetch tools and remote MCP headers are not covered. |
| A3: Ordinary primary resolution, resolution-time fallbacks, direct/custom pools and auxiliary direct/vision/cache lookup | Explicitly refused for managed profiles | `runtime_provider.py`, `runtime_provider_backends.py`, `auth.py`, `agent/credential_pool.py` and `agent/auxiliary_client.py` deny ordinary direct OpenAI, custom/automatic routes, in-scope overrides and legacy OpenAI/custom pools. Registry `model.key_env` does not supply a managed inference credential. Explicit Anthropic and canonical OpenRouter env credentials are tested; Codex is still a distinct OAuth provider, not part of this deny. The typed private-pipe capability is built directly in the fixture route, not via a string sentinel. |
| A3: Remaining provider and SDK readers | Unsupported and blocking | Manual entries under other provider IDs, direct model/status/runtime entry points, in-session fallback, provider/SDK implicit authentication outside the guarded calls, and arbitrary alias values lack complete provenance coverage. Recognition of the Codex OAuth ID is not a managed-profile OAuth sign-in/refresh test. |
| A3: Direct OpenAI audio, image generation, OpenAI-backed mem0, Google Meet launch, subagent credential inheritance | Explicitly refused for managed profiles | The tested call paths deny before selecting inline/audio keys, making the direct SDK client or launching the child. Guard locations: `tools/{transcription_cloud,tts_tool_openai,voice_live,tool_backend_helpers,delegate_tool_config}.py`, `plugins/image_gen/openai`, `plugins/memory/mem0`, `plugins/google_meet/process_manager.py`. Independent supported paths such as the explicitly selected Nous audio gateway and separate Codex image OAuth plugin do not receive a vault key. |
| A3: Remaining tools and plugins | Unsupported and blocking | Video generation/provider plugins, QQBot, standalone Google Meet, pre-existing memory clients, alternate MCP credential names/transports and unreviewed tool or plugin SDKs were not verified. Neither the named child-env filter nor denial of one SDK adapter establishes those boundaries. |
| A3: Config/credential diagnostics (`doctor*`, `dump.py`, status/setup paths, terminal env passthrough) | Protected & fenced for retired OpenAI slot | `dump.py`, `doctor_live.py`, `doctor_config.py`, `setup_tts.py`, and `status.py` fence retired `OPENAI_API_KEY` / `OPENAI_BASE_URL` reads; `dump.py` and `doctor_live.py` route through `get_secret_str` and `ensure_profile_lease_and_dotenv` (`test_provider_key_gate_a_closure.py`, `test_doctor.py` 60/60). No full installed-bundle artifact scan has run yet. |
| A4: Process ownership preflight, OS-locked lease claims, exclusive transition | Protected in preflight/migration module; full bundle soak in Gate B | `aro_bootstrap.py` exports `SEC01_LEASE_PROTO` via Windows PEB (`SetEnvironmentVariableW`), `profile_lease.py` enforces OS-locked `.profile-reader-claims/<pid>.json` + actual OS image `exe` checks, and `provider_key_transition_preflight.py` runs fail-closed exact-profile census (`preflight_profile_transition` / `exclusive_profile_transition`) used by `migrate_legacy_provider_keys_exclusive` (`test_provider_key_transition_preflight.py` 21/21 real subprocess + adversarial tests). No shipping Gate B UI triggers transition yet. |
| Gate B: Normal Desktop Settings and production worker broker | Wired & verified in component/E2E specs; VM soak pending | `aro_cli/provider_key_migrate_entry.py` + `apps/desktop/electron/{provider-key-broker.ts,provider-key-ipc.ts,main.ts,preload.ts}` wire Windows DPAPI broker (`readProviderKey` private pipe), pre-dotenv `migrate_legacy_provider_keys_exclusive` / `retire_legacy_openai_slot_exclusive` startup & transition coordinator, status-only `aro:provider-key:*` IPC, and protected-pipe readiness/catalog wiring (`protected_openai.py`, `main.py`, `model_switch_providers.py`, `config_env.py`). Desktop UI (`credential-key-ui.tsx`, `windows-provider-vault.tsx`, `model-settings.tsx`, `onboarding`) renders status-only Windows Vault controls without plaintext inputs on local Windows profiles. Live installed NSIS upgrade soak on a disposable Windows VM remains Milestone 3. |

**Gate A signed off; Gate B code & automated verification complete — Milestone 3 (disposable Windows VM NSIS upgrade verification) remains before release.**
All Gate B automated suites pass after final edits: 15-file SEC-01/Gate B Python suite (`182 passed, 0 failed, 11 skipped` on `win32`), `check_profile_scope_patterns.py` (`0` findings), `ruff` (`All checks passed!`), Desktop platform Vitest (`4 files, 26 passed`), Settings UI Vitest (`4 files, 61 passed`), Electron DPAPI + Gate B pre-dotenv migration E2E + prompt build specs (`14 passed, 0 failed`), and Electron `tsc` (`0` errors in modified files; pre-existing `@hermes/shared/skin` in `local-skin.ts` only). Remaining pre-release items: interactive unlocked desktop UIA run of `provider-key-entry.spec.mjs` (`3762504530` when non-interactive) and Milestone 3 disposable Windows VM installed-app upgrade & forensic scan. See [HANDOFF.md](../../.agent/aro-program/HANDOFF.md).

The new transaction is registered in the real shared writer and loader seams but no normal
product entry point creates the OpenAI deny marker. On a synthetic profile the OS lock stayed
held across the private exchange; the contending process was denied for the claimed slot and
its allowed setting update preserved BOM, mixed line endings and neighboring bytes.

Release closure requires a real Windows installed-app upgrade test with temporary profiles:
create/rotate/delete, interrupted and repeated migration, worker shutdown, local BYOK
against a loopback fixture, negative assertions for renderer and child-process exposure,
and scans of resulting config, SQLite, JSON, and diagnostic artifacts using synthetic keys.
Component tests are not evidence of those end-to-end properties.
