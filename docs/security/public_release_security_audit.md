# OLYQA public-release security audit

**Date:** 2026-11-30. **Scope:** the desktop app, agent worker, OLYQA Cloud Gateway (source + deployed
endpoint), build/release artifacts, and the full Git history of `samjuniors/OLYQA` (all 45 remote
branches). **Method:** code review, targeted pattern scans, unit tests, artifact extraction, and
unauthenticated probes of the deployed gateway. Nothing was deployed and no production Firebase or
Cloudflare setting was changed. Related: [THREAT_MODEL.md](THREAT_MODEL.md),
[SECRETS_AND_CONFIGURATION.md](SECRETS_AND_CONFIGURATION.md).

Status legend: **Verified** (checked and tested here), **Partial** (part checked), **Blocked**
(needs owner console access), **Not tested**.

## 1. Environment at audit time

| Item | Value |
|---|---|
| Main checkout | `feat/aro-ui-audit-vs-claude-code` @ `b8f6d17729` (PR #53), clean. This branch was later rebased onto `8a27869be1` (SEC-01 vault work); the SEC-01 section below comes from that work |
| PR #54 worktree | `fix/aro-first-run-runtime-source` @ `8f43336bd2`, clean |
| PR #55 worktree | `fix/aro-cloud-build-config` @ `b0a148d88d`, clean; this audit branch `security/public-release-audit` stacks on it |
| CI | Not run: GitHub Actions jobs are refused for account billing (deferred by owner) |
| Electron suite baseline (PR #53 head) | 44 failing / 3436, all pre-existing (rebrand leftovers, Windows-host and load-sensitive tests) |

## 2. Findings

| ID | Sev | Finding | Status |
|---|---|---|---|
| SEC-01 | **P1 (blocker)** | User provider API keys are stored as plaintext `KEY=value` in `HERMES_HOME/.env` (`aro_cli/config.py:2772 save_env_value`). On Windows that is `%LOCALAPPDATA%\hermes\.env`. The per-user profile ACL keeps other OS users out, but backups, disk images, and any process running as the user can read the keys. Violates "never write provider keys to ordinary environment files." | Open; vault integration in progress, see the SEC-01 section below |
| SEC-02 | **P1 (blocker)** | The Firebase web API key's Google Cloud restrictions and the project's auth settings can't be verified from the repo. Without API restrictions the public key works for any API enabled on the project, including billable ones (e.g. Gemini). | Blocked: owner console |
| SEC-03 | P1 | Gateway quotas are per Firebase identity. Anyone can multiply quota with more Google accounts. There's no per-IP, global, or concurrency limit. **Fixed here:** anonymous Firebase identities are now rejected, so the public key can't mint unlimited free identities. | Partial |
| SEC-04 | P1 | The gateway is an open BYOK relay for any signed-in Google account: it forwards any provider key through the founder's Cloudflare AI Gateway. Stolen keys could be laundered through founder infrastructure. | Open |
| SEC-05 | P1 | The deployed gateway is older than `services/aro-gateway/src`. Its 401s lack `x-aro-gateway-error` and `"source":"aro-gateway"`, so PR #53's token resend and sign-in recovery won't fire in production, and the anonymous-identity rejection isn't live. | Verified (live probe); owner redeploy |
| SEC-06 | P2 | Founder PII in tracked files: your Windows username / home path in 10 files, and local project paths in 15. 107 internal program notes under `.agent/` and 58 screenshots under `docs/research/screenshots/` have not been reviewed for personal data. Your email is **not** in any tracked file or commit content scanned. | Open before public-source |
| SEC-07 | P2 | A renderer could override the sign-in API key / OAuth client via `aro:auth:login`. **Fixed here:** any renderer-supplied config is rejected; only main's shipped config is used. | Verified (fixed) |
| SEC-08 | P2 | Logout deletes the local encrypted session, but the Firebase refresh token is not revoked server-side. The ID token never leaves main, so exposure is limited to a stolen device. | Accepted; document |
| SEC-09 | P3 | The loopback OAuth listener: any local POST or `error=` request aborts a sign-in in progress (DoS only). A user cancelling at Google, which sends no `code`, waits out the timeout instead of failing fast. | Open, low |
| SEC-10 | P3 | `builder-debug.yml` in the local `release/` folder contains the build machine username. It was **not** published (the beta.1 release has only the installer, blockmap and `latest.yml`). | Verified not published |
| SEC-11 | P2 | An installed app honoured `ARO_*` env vars, so a hostile launching environment could swap the sign-in identity or trusted gateway. **Fixed here:** overrides and `.env.local` apply only when `!app.isPackaged`. | Verified (fixed) |
| SEC-12 | **P1 (before public-source)** | Commit metadata: ~190 fork commits (153 on `OLYQA`) are authored and committed with the founder's personal email (`git config user.email`). The content scan in §3 doesn't cover author fields. Once the repository is public, anyone can read the address from `git log`. The contributor-attribution CI check asks for each author email to be mapped in `contributors/emails/`, which would also put it in a tracked file. | Open; owner decision |

### SEC-01 — Windows provider-key storage (P1; open)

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
  errors, confirmed on HEAD. Exact commands are in the [handoff](../../.agent/aro-program/evidence/handoff-history/SEC-01-2026-11-30-to-12-03.md#sec-01-continuation--2026-11-30).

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

#### Reader/writer boundary inventory — November 30, 2026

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

## 3. Secret exposure (values never printed)

Scanned every commit reachable from any remote branch with `git log --all -G` for: Google API key,
Google OAuth client secret, private key blocks, service-account JSON, OpenAI / Anthropic / GitHub /
AWS / Slack tokens, Cloudflare API token assignments, Firebase refresh tokens, your home path, and
your email. Each match was classified by shape (length, character variety, fake markers) without
printing it.

| Type | Matches | Classification | Exposure | Action |
|---|---|---|---|---|
| OpenAI-shaped `sk-…` | 61 commit/file pairs | Test fixtures (`tests/**`, `ssh-connection.test.ts`); upstream and fork-imported | None | None |
| Anthropic-shaped `sk-ant-…` | 49 | Test fixtures and docs examples, all 27–40 chars (real API/OAuth tokens ≈108) | None | None |
| Google API key | 6 | 1 test fake; 5 in an upstream-authored `gif-search` skill (Tenor API key, history only, not in HEAD) | Upstream third-party key | None for founder |
| Google OAuth client secret | 2 | Upstream test, removed | None | None |
| Service account | 5 | `"type": "service_account"` strings in fakes, no key material | None | None |
| AWS key | 21 | Test fixtures | None | None |
| GitHub token | 14 | Test fixtures; one is GitHub's published documentation example | None | None |
| Slack token | 65 | Docs placeholders 15–25 chars (real ≥ 50) | None | None |
| Private key block | 15 | Redaction-test fixtures: header only, or a body of 0–6 characters (a real RSA key is >1,500) | None | None |
| Cloudflare token assignment / Firebase refresh token | 0 | No match | None | None |
| Your email | 0 | No match | None | None |
| Your home path | 10 files (all still in HEAD) | Docs, evidence, test fixtures | PII | SEC-06 |
| Your email in commit **metadata** (author/committer) | ~190 commits | Not file content: git author fields | PII once public | SEC-12 |

**No founder credential was found in Git history, the current tree, or the beta.1 build.**
Nothing needs revoking on this evidence. Limitations: the patterns above only (no entropy-wide
scanner such as gitleaks was available; installing one needs approval), and the published
installer wasn't downloaded. The identical local build was extracted and scanned instead.

### Build artifacts

`scan-artifact-secrets.mjs` over the extracted beta.1 `app.asar`, `app.asar.unpacked`,
`install-stamp.json`, `app-update.yml`, `latest.yml` and `dist/`: **0 credential matches.** The only
privacy finding was in the unpublished `builder-debug.yml` (SEC-10). Re-run with the scanner reading
`app.asar` entries directly (`scan-artifact-secrets.mjs release/win-unpacked`): 0 credentials; one
privacy match, a sample `C:\Users\…` path inside node-pty's bundled `windowsPtyAgent.test.js`
(third-party fixture, not the build machine's user).

## 4. Firebase / Google OAuth

| Check | Status | Evidence |
|---|---|---|
| Project pinned (`aro1-e35ac`), ID-token `aud`/project validated | Verified | `aro-firebase-auth.ts`, `aro-cloud.config.json` single source |
| Authorization code + PKCE S256, random `state` checked, loopback `127.0.0.1` ephemeral port, single use, timeout | Verified | `aro-firebase-login.ts`, tests |
| No OAuth client secret embedded | Verified | `googleClientSecret` never set; see SECRETS doc on Google desktop clients |
| Tokens never reach renderer / logs | Verified | `sanitizeSession` returns uid/email/name/photo/expiry; `redactAuthSecrets` on errors |
| Sessions stored OS-encrypted, never plaintext | Verified | `aro-account-store.ts` strict envelope |
| Expired token never used after failed refresh | Verified | existing `aro-auth-ipc.test.ts` |
| Renderer can't change sign-in identity | Verified (fixed, SEC-07) | new test |
| Firebase Security Rules deny-by-default | **Blocked** | No Firestore/Storage/RTDB client code and no rules files in the repo; owner must confirm in console |
| API key restricted to Identity Toolkit + Token Service | **Blocked** | Owner console (SEC-02) |
| Anonymous / email-password providers disabled if unused | **Blocked** | Owner console; gateway now rejects anonymous anyway |
| Server-side refresh-token revocation on logout | Not implemented | SEC-08 |

## 5. Cloudflare gateway

Deployed `https://aro-cloud-gateway.aro-cloud-gateway.workers.dev`, probed without credentials:

| Probe | Result |
|---|---|
| `GET /health`, `/ready` | 200 (`ai: true`) |
| `GET /v1/me`, `/v1/usage` without token | 401 |
| Forged JWT, `alg: none` JWT | 401 |
| `/admin`, `/debug` | 404 |
| Query string | 400 |
| CORS headers | none (browsers can't read cross-origin) |

Source review (`services/aro-gateway/src/index.mjs`) and tests (16/16 pass):
RS256-only with pinned JWKS and throttled key-rotation refresh; `iss`/`aud`/`exp`/`nbf`/`iat`/`sub`
checked; subject comes only from the token; one atomic D1 statement per quota; 1 MiB body cap with
streaming enforcement; fixed upstream routes only; provider headers (e.g. `set-cookie`) never
relayed; `cf-aig-collect-log: false`; no logging; secrets only via Worker bindings.

Attacks reviewed: direct calls (need a valid token; quota server-side), replay (a replayed valid
token spends that user's own quota until it expires, ≤1 h), client modification (no client-supplied
value affects identity or quota; tested), many identities (SEC-03), stolen-key relay (SEC-04).

## 6. Multi-user isolation

| Property | Status | Evidence |
|---|---|---|
| Per-OS-user local data | Verified (design) | `HERMES_HOME` defaults under `%LOCALAPPDATA%`; Electron `userData` per user |
| Per-profile sessions and OLYQA Cloud sign-in | Verified | account store keyed by profile; worker can only get its own profile's token (`aro-runtime-supervisor.ts answerCloudIdToken`) |
| Cloud usage attributed to authenticated user | Verified | gateway tests |
| No default developer / founder / test identity | Verified | no hardcoded identities or emails in app/gateway code |
| No auth bypass in production builds | Verified | no bypass flags; renderer dev fixtures gated on `import.meta.env.DEV` |
| Provider keys protected from other OS users | Partial | folder ACL only, plaintext (SEC-01) |

## 7. Tests executed for this audit

See the final report in the PR description for exact commands and counts. New tests:
`electron/aro-cloud-config.test.ts` (installed app ignores env; `.env.local` dev-only and not
merged into `process.env`), `electron/aro-auth-ipc.test.ts` (renderer can't override identity;
empty config → "not configured", no browser, no gateway), `scripts/scan-artifact-secrets.test.mjs`
(scanner flags credential shapes, allows only shipped public config, never returns values),
`services/aro-gateway/test/gateway.test.mjs` (anonymous identities rejected; usage/quota attributed
to the verified subject only).

## 8. Public-release remediation checklist

Owner (console / decisions):
- [ ] Restrict the Firebase web API key to Identity Toolkit API + Token Service API (SEC-02).
- [ ] Confirm that no unused billable API (e.g. Generative Language) is enabled on the project.
- [ ] Disable Anonymous and unused sign-in providers; consider blocking new-account creation
      outside the app if a beta allowlist is wanted.
- [ ] Set deny-all rules for any enabled Firestore / Storage / Realtime Database.
- [ ] Create a **Desktop app** OAuth client and fill `apiKey`, `googleClientId`, `gatewayUrl` in
      `apps/desktop/aro-cloud.config.json`.
- [ ] Review, then redeploy the gateway from current source (SEC-05).
- [ ] Decide on abuse limits: per-IP rate limiting (Cloudflare rate-limiting rules) and a global
      daily cap (SEC-03), plus a provider-key policy for the relay (SEC-04).
- [ ] SEC-12: switch `git config user.email` to the GitHub noreply address
      (`<id>+<login>@users.noreply.github.com`) for all future commits, and enable "Block command line
      pushes that expose my email" in GitHub settings. Before going public, decide whether to rewrite
      existing author/committer emails (`git filter-repo --mailmap`). This rewrites every SHA and
      needs coordinated force-pushes, so it is the owner's call.
- [ ] Review `.agent/`, `docs/research/screenshots/`, `evidence/` and remove personal paths before
      making the repository public (SEC-06). A history rewrite is only needed if any of these
      contain something sensitive; paths alone can be fixed going forward.

Engineering:
- [ ] SEC-01: finish the Windows DPAPI vault (Milestone 3 installed-upgrade verification; see the SEC-01 section).
- [ ] SEC-04: bind relay use to a verified account state, or restrict relay to providers/keys the
      user registered.
- [ ] SEC-09: fail fast on a Google `error` redirect; ignore stray loopback POSTs.
- [ ] Add `scan-artifact-secrets.mjs` to the release build so the installer can't be published if it
      finds a credential.
- [ ] Optional: server-side refresh-token revocation on logout (needs a gateway endpoint with
      Admin credentials held only in the Worker).
