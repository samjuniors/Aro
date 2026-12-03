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
| A1: Named clone/clone-all, tar export, same-path create (`profiles.py`) | Explicitly refused for managed profiles | A marked source cannot be cloned or exported; a marked destination cannot be replaced by `create_profile`. Clone and tar export hold the source dotenv lock across copying and exclude local vault metadata. Windows tests assert the lock during tar copy; this serializes the cooperating same-home transition, not profile renames or arbitrary writers. Fresh tar import rejects foreign vault metadata. |
| A1: Full/automatic ZIP backup and restore, quick snapshot/rollback (`backup.py`, `backup_restore.py`) | Explicit refusal, tested for manual paths | Known managed trees refuse full archive export/restore and quick rollback; managed homes refuse quick snapshots. ZIP import skips vault runtime state; actual dotenv restore, including external members, uses the shared lock and rechecks the target. Existing older snapshots/backups may still contain legacy plaintext. Full-operation exclusion against a profile transitioning concurrently and unattended repair/install wrappers remain blocking. |
| A1: Distribution install/update, `import-agent` and sync command | Explicit refusal | Forced distribution replacement and agent import/sync refuse a recognized managed target. Tests exercise the forced install and sync command. Distribution-owned paths exclude vault metadata, including nested wholesale copy. Work already running when a profile transitions and independent import hooks are not covered. |
| A1: Desktop `aro-migration.ts` legacy directory copy | Explicit refusal, tested preflight only | Refuses a marked root or named profile on either side before copying; recursive copy excludes local vault state. Does not acquire Python lifecycle locks; a concurrent transition is still unsupported. This path is not DPAPI migration. |
| A1: Local Desktop delete, rename, directory replacement | Partly protected and tested | The confirmed-delete hook purges only the captured old identity; vault-file tests cover rename and recreation. Offline/CLI deletion, orphan recovery, and installed transport-switch lifecycle remain unverified. |
| A2: Desktop/Dashboard Env, onboarding and CLI setup/config/auth; REST Tools/MCP/messaging/memory | Shared dotenv writer protected and tested; integration blocking | `config.save_env_value`/`remove_env_value` and relay migration hold the profile lock and deny the slot. Reveal is filtered through `load_env`. Credential-lifecycle auth/config mirrors are not atomic with dotenv; normal Desktop status/entry/remove and onboarding are not wired. |
| A2: Profile dotenv backfill and channel scrubbing; mem0/OpenViking setup | Protected and tested | These file paths now share the OS lock and consult retirement policy. A managed home is skipped by backfill; a managed default cannot donate its dotenv. Tests cover channel cleanup and unrelated plugin writes preserving BOM, mixed line endings and neighboring bytes. |
| A2: Shell installers, Docker, update/repair and independent writers | Unsupported and blocking | `scripts/install.sh` seeds profile dotenv, `setup-aro.sh` seeds a project dotenv, and `docker/stage2-hook.sh` edits dotenv outside the Python transaction. Older installers, raw filesystem/Shell writes, unreviewed normalizers and arbitrary third-party plugins can neither be serialized nor certified by the reader deny. Do not point those paths at a profile eligible for transition. |
| A3: Shared dotenv, external-secret registry, local and MCP stdio child env | Protected and tested for named slots only | `agent/secret_scope.py`, `aro_cli/env_loader.py`, `agent/secret_sources/registry.py`, `tools/environments/local.py`, and `tools/mcp_tool_config.py` deny `OPENAI_API_KEY` and its case-insensitive suffixed forms after the applicable scope/child overlays. The Windows A→B→A test uses an administrator overlay, inherited values and child overrides. Arbitrary names/values, independent processes, external fetch tools and remote MCP headers are not covered. |
| A3: Ordinary primary resolution, resolution-time fallbacks, direct/custom pools and auxiliary direct/vision/cache lookup | Explicitly refused for managed profiles | `runtime_provider.py`, `runtime_provider_backends.py`, `auth.py`, `agent/credential_pool.py` and `agent/auxiliary_client.py` deny ordinary direct OpenAI, custom/automatic routes, in-scope overrides and legacy OpenAI/custom pools. Registry `model.key_env` does not supply a managed inference credential. Explicit Anthropic and canonical OpenRouter env credentials are tested; Codex is still a distinct OAuth provider, not part of this deny. The typed private-pipe capability is built directly in the fixture route, not via a string sentinel. |
| A3: Remaining provider and SDK readers | Unsupported and blocking | Manual entries under other provider IDs, direct model/status/runtime entry points, in-session fallback, provider/SDK implicit authentication outside the guarded calls, and arbitrary alias values lack complete provenance coverage. Recognition of the Codex OAuth ID is not a managed-profile OAuth sign-in/refresh test. |
| A3: Direct OpenAI audio, image generation, OpenAI-backed mem0, Google Meet launch, subagent credential inheritance | Explicitly refused for managed profiles | The tested call paths deny before selecting inline/audio keys, making the direct SDK client or launching the child. Guard locations: `tools/{transcription_cloud,tts_tool_openai,voice_live,tool_backend_helpers,delegate_tool_config}.py`, `plugins/image_gen/openai`, `plugins/memory/mem0`, `plugins/google_meet/process_manager.py`. Independent supported paths such as the explicitly selected Nous audio gateway and separate Codex image OAuth plugin do not receive a vault key. |
| A3: Remaining tools and plugins | Unsupported and blocking | Video generation/provider plugins, QQBot, standalone Google Meet, pre-existing memory clients, alternate MCP credential names/transports and unreviewed tool or plugin SDKs were not verified. Neither the named child-env filter nor denial of one SDK adapter establishes those boundaries. |
| A3: Config/credential diagnostics (`doctor*`, `dump.py`, status/setup paths, terminal env passthrough) | Unsupported / blocking | Review export/redaction and live probes; a masked renderer listing is not evidence about traces, child env, or SDK cache. No installed artifact scan has run. |
| A4: Already-running worker, normal restart, compatibility serve, independent bridge, remote/cloud | Unsupported and blocking | The native harness tests private-pipe binding, two owned profiles, key removal, restart and shutdown. It does not prove exclusion of a worker started before transition. There is no shipping transition entry point; do not add one that can proceed without positive shutdown and exclusion of racing launches for the exact profile. Unidentifiable, mixed-version, or independent workers block transition. A marker does not invalidate their inherited env, clients or caches. |
| Gate B: Normal Desktop Settings and production worker broker | Not started, intentionally gated | No production server/Settings path creates ownership or enables migration. A temporary unsigned source bundle compiled; it was not installed, signed or launched. |

**Gate A verdict: not enforceable for activation.** The individually tested refusals hold
for the cooperating source paths listed above. Whole ZIP/restore and Desktop/installer
transfer exclusion, independent writers and reliable rejection of pre-transition workers
remain blockers. See the [final boundary handoff](../../.agent/aro-program/HANDOFF.md#sec-01-gate-a-boundary-check--2026-11-30)
for exact Windows verification and the previous unchanged-HEAD test comparison.

The new transaction is registered in the real shared writer and loader seams but no normal
product entry point creates the OpenAI deny marker. On a synthetic profile the OS lock stayed
held across the private exchange; the contending process was denied for the claimed slot and
its allowed setting update preserved BOM, mixed line endings and neighboring bytes.

Release closure requires a real Windows installed-app upgrade test with temporary profiles:
create/rotate/delete, interrupted and repeated migration, worker shutdown, local BYOK
against a loopback fixture, negative assertions for renderer and child-process exposure,
and scans of resulting config, SQLite, JSON, and diagnostic artifacts using synthetic keys.
Component tests are not evidence of those end-to-end properties.
