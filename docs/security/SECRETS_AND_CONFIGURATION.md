# Secrets and configuration

OLYQA is distributed publicly and its repository will be public. Everything in this repository and
everything inside an installer must be safe for an arbitrary person to read. This document says
where each kind of value lives and what must never happen to it.

## The four categories

| Category | Examples | Where it lives | May ship in the app? |
|---|---|---|---|
| **Public client configuration** | Firebase project ID, auth domain, Firebase web API key, Google OAuth *Desktop* client ID, OLYQA Cloud Gateway URL | `apps/desktop/aro-cloud.config.json` (committed, bundled into main) | **Yes.** These identify the app; they grant nothing on their own. |
| **Local developer configuration** | A dev Firebase project's key, a local `wrangler dev` gateway URL | `apps/desktop/.env.local` (gitignored; template: `apps/desktop/.env.example`) or the shell environment | **No.** Read only by an unpackaged app. An installed app ignores it. |
| **Server-side secrets** | `CF_AI_GATEWAY_TOKEN`, Cloudflare API tokens, Firebase Admin / service-account keys, signing keys | Cloudflare Worker encrypted secrets (`wrangler secret put`), CI secret stores, the owner's password manager | **Never.** Not in Git, config, build logs, crash reports or installers. |
| **User-owned credentials** | A user's OpenAI/Anthropic/OpenRouter key, their OLYQA Cloud sign-in | On the user's machine only (see below) | Never shipped; created by the user at run time. |

### Public client configuration

`aro-cloud.config.json` holds public identifiers only. An empty value means "not configured", and
the app shows that honestly (sign-in reports *"OLYQA Cloud sign-in is not configured in this
build"*; no gateway is offered). `electron/aro-cloud-config.ts` → `resolveAroCloudConfig()` is the
one reader.

A public Firebase web API key is safe to publish **only when the owner restricts it** (see
"Owner actions"). Without restrictions it can be used against any API enabled on the Google Cloud
project, including billable ones.

The Google OAuth client must be of type **Desktop app**. Google issues desktop clients a
`client_secret` that it documents as *not confidential*. OLYQA's flow does not send one today
(`googleClientSecret` is never set). If Google's token endpoint requires it for the chosen client,
that value is a public desktop identifier, not a server secret. It still never goes in this
repository until the owner decides, and it must never be a *Web application* client's secret.

### Local developer configuration

```
cp apps/desktop/.env.example apps/desktop/.env.local   # fill in dev values; never commit
```

* The file is gitignored (root `.gitignore`: `.env.local`). `apps/desktop/.env.example` holds
  empty placeholders only.
* `devEnvironment()` reads it into a private object for the OLYQA Cloud config only. It is never
  merged into `process.env`, so it cannot leak into backend child processes.
* `app.isPackaged` turns both the file and `ARO_*` environment overrides off. An installed OLYQA's
  identity and trusted gateway come only from the shipped `aro-cloud.config.json`
  (tested: `electron/aro-cloud-config.test.ts`).
* electron-builder packages only `dist/**`, `assets/**`, `public/**` and `package.json`, so a
  local env file cannot enter an installer.

### Server-side secrets

* The gateway reads `CF_AI_GATEWAY_TOKEN` from a Worker secret binding. `services/aro-gateway/wrangler.jsonc`
  and `.dev.vars*` are gitignored. `wrangler.example.jsonc` contains placeholders only.
* The gateway has no endpoint that returns configuration or secrets. Its only routes are
  `/health`, `/ready`, `/v1/me`, `/v1/usage` and the fixed BYOK AI routes.
* The gateway never logs (`console.*` is unused) and sets `cf-aig-collect-log: false` so Cloudflare AI
  Gateway does not store prompts.

### User-owned credentials

| Credential | Storage today | Status |
|---|---|---|
| OLYQA Cloud (Firebase) session: ID + refresh token | Electron `safeStorage` (DPAPI on Windows) in the user's app data; refuses to persist if encryption is unavailable (`aro-account-store.ts`) | Meets the requirement |
| Provider API keys entered in Settings or `hermes setup` | **Plaintext** `KEY=value` lines in `HERMES_HOME/.env` (`aro_cli/config.py::save_env_value`), under `%LOCALAPPDATA%` on Windows. A Windows DPAPI vault is being integrated (below) | **Does not meet the requirement until SEC-01 closes.** Protected only by the user-profile folder ACL. See audit finding SEC-01. |
| Credential Vault items (`agent/vault_store.py`) | Encrypted vault file | Separate feature; not used for provider keys |

### Windows Desktop provider keys (SEC-01)

**Not active in the product.** The Electron vault, migration helper, private Windows worker
transport, direct OpenAI inference, and the native Windows OpenAI key prompt are available for
integration. The prompt is not shipped or exposed by Settings, and only a trusted launch that
enables the transport can use the protected inference route. Desktop settings, ordinary
workers, the standalone CLI and the compatibility server still use their existing credential
paths. An upgrade with this change alone does not migrate `.env` or protect keys entered in
Settings. Local BYOK remains the default and no gateway is required.

The Windows vault is for Electron main only. It uses `safeStorage`, with no plaintext
fallback, and stores binary ciphertext records in the application's per-user `userData`
directory. The encrypted payload binds each key to its canonical profile home and provider
slot. The caller must supply a trusted canonical local profile home and the catalog-derived
set of eligible slots; caller-supplied renderer paths or arbitrary environment names are not
an authorization policy. New and updated writes verify the encrypted value and use a flushed
temporary ciphertext file before replacement. A failed decryption is not treated as an
empty record. Missing/unavailable encryption and damaged records produce value-free errors.

#### Legacy migration contract

Migration must be invoked by a trusted, exclusive profile coordinator, not a dashboard
endpoint or an ordinary CLI invocation:

1. Snapshot the profile's `.env` and prepare a batch containing only recognized literal
   provider entries. Keep the original entry when the file contains ambiguous assignments,
   external secret references, or a retained dotenv assignment depends on a selected key.
2. Electron main verifies existing values, imports the batch, and decrypts the persisted
   records before authorizing cleanup. A conflicting encrypted value stops the migration.
3. The cleanup helper requires verification of the entire batch and an unchanged `.env`
   snapshot. It atomically removes just the verified assignments, preserving unrelated
   bytes, line endings and UTF-8 BOM. An interruption before cleanup leaves the original
   entries available; retry verifies already-imported values rather than replacing them.

The helper cannot arbitrate arbitrary external edits between the snapshot check and the
filesystem replacement. Do not enable it without coordinating all supported profile
writers and handling legacy values in other supported sources. This does not erase keys
from older backups, synced files, raw filesystem remnants, or logs. If a key has already
been exposed, rotate it at the provider instead of relying on migration to revoke it.

#### Ownership and recovery (not yet active in normal Desktop)

Removing a vault key does not remove its encrypted owner record. A protected empty slot
must not fall back to a previously used dotenv value. An interrupted fixture migration can
leave a non-secret legacy deny marker alongside an unchanged dotenv file; retry with the
same vault and profile rather than opening or copying the old value. Corrupt or key-only
ownership records require explicit recovery; never interpret them as an unclaimed slot.
Older runtimes do not honor this policy, and some import/restore and helper writers are
not yet coordinated. See the release gate for the activation checklist.

#### Threat model

Windows DPAPI protects ciphertext against ordinary file disclosure outside the protecting
Windows user context. It is not isolation from a malicious program running as the same
Windows user, administrators, a debugger, in-process plugins, or OS-level memory dumps.
Node and Python strings cannot promise timely zeroization. Do not include credential
payloads in crash data, HTTP logging, support bundles, command arguments, or subprocess
environments. See the [architecture proposal](../architecture/0033-windows-provider-key-vault.md)
and [release gate](public_release_security_audit.md) for integration requirements.

## Rules (enforced by review and by the tests listed)

1. No secret values in Git, ever, including history. A committed credential is compromised: revoke
   and rotate it, don't just delete it.
2. No new `ARO_*`/`HERMES_*` env var for non-secret config. Public config goes in
   `aro-cloud.config.json`; behaviour goes in `config.yaml`.
3. No environment override of identity or trust in an installed build
   (`aro-cloud-config.test.ts`).
4. The renderer cannot choose the sign-in identity (`aro-auth-ipc.test.ts`: renderer-supplied
   API key / OAuth client / project rejected).
5. Tokens never reach the renderer. The auth IPC returns only uid, email, display name, photo and
   expiry.
6. Before any release, scan the artifacts:
   ```
   node apps/desktop/scripts/scan-artifact-secrets.mjs apps/desktop/dist <extracted app.asar> apps/desktop/release/latest.yml
   ```
   Exit code 1 means a credential-shaped value was found. Privacy findings (a build machine
   username in a path) must be cleaned before publishing that file.
