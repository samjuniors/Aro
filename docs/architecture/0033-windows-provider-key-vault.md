# Windows provider-key vault (SEC-01)

Status: storage, legacy-cleanup helpers, the private Windows worker transport, opt-in
OpenAI inference, and native OpenAI key entry are implemented. Product activation is pending.
See [the release gate](../security/public_release_security_audit.md).

## Sticky slot ownership and legacy write coordination

Electron writes a versioned DPAPI owner record bound to the canonical directory identity
and slot before persisting the first key. This record contains no credential and is not
removed when the key is removed. Missing ciphertext plus a validated owner is a managed,
empty slot. A key-only experimental record, corrupt or unrecognized metadata, wrong
profile binding, and unavailable DPAPI are errors, not permission to try plaintext.
An entirely absent record set means unclaimed at the vault layer; that is not a fallback
authorization for an already-retired profile. Desktop's confirmed deletion path purges
owner records, key ciphertext, and interrupted writes for the removed identity.

The Python fixture migrates only `OPENAI_API_KEY`. After exact correlated encrypted
readback, under the same OS lock held from before the dotenv snapshot, it publishes a
non-secret per-profile legacy deny marker before atomically cleaning dotenv. The marker is
a deny signal, not a DPAPI credential authority. Presence with an unknown format or an
unreadable marker denies rather than authorizes. Core writes recheck authorization inside
the lock. A failure after the marker is written leaves the original entry on disk but
disables its use through the guarded paths. Retry from the verified vault; do not delete
markers or fall back to plaintext. An OS lock on the stable `.env.write.lock` sibling
releases when its holder exits; the file itself is intentionally retained.

Deleting both local ownership indicators, using an older executable, or copying a live
profile outside the coordinated APIs is outside the tested behavior. Do not grant a
renderer generic file write access to this metadata. The trusted main IPC and upgrade
policy must explicitly fence ambiguous state, mixed versions, and noncooperating writers
before activating the product. See the [reader/writer audit](../security/public_release_security_audit.md#readerwriter-boundary-inventory--november-30-2026).

## Private transport, verified on Windows

A trusted launch spec can supply a profile-bound `readProviderKey` callback to the
supervisor. The supervisor appends a non-secret launch flag for the owned Windows child.
The worker moves the inbound pipe off standard input before server startup and gives
child processes `NUL` instead. Private requests name only a validated slot; replies go
back to the exact child generation. Reserved methods and reply IDs are not forwarded
through renderer RPC, session replay, or the WebSocket sidecar. Lookups have a size cap,
a deadline, and a bounded number of waiters. Shutdown wakes waiters and drops queued keys.

## Protected direct OpenAI inference

A trusted launch must enable the pipe, and the session must resolve explicitly to
`openai-api`. The worker rejects endpoint and explicit credential overrides. The SDK
receives a non-secret placeholder bound to one primary agent. The private HTTP transport
checks the final HTTPS destination, method, path, and `Host` before looking up the launch
profile's `OPENAI_API_KEY`. It uses standard TLS verification without environment proxies
or redirect following, does not pass wire trace callbacks, and replaces unsuccessful
upstream responses with value-free errors. Missing or failed lookups return a safe auth
error. Per-turn dotenv adoption, credential pools, and provider fallback are disabled for
this protected route; ordinary workers use their existing resolution paths.

On November 30, 2026, a native Windows fixture used real Electron DPAPI and two concurrent
Python `tui_gateway.entry` workers to run actual `session.create` / `prompt.submit` turns.
It verified each bearer by digest, removed one key to prove the turn failed without adopting
its synthetic legacy `.env` key, then restored the vault entry and confirmed inference in the
same session. The test also checked inherited stdin in a descendant, rejected generic
renderer-side requests and replies, and scanned supervisor logs and diagnostics. Python
regressions cover invalid URL/Host, another agent attempting to use the capability, missing
keys, and auth responses echoing the key. The fixture substitutes loopback after destination
validation; it does not prove a live OpenAI connection, real TLS, Responses API turns, or an
installed-product upgrade.

## Native Windows key entry and replacement

`provider-key-entry.ts` is a trusted Electron main-only entrypoint for `OPENAI_API_KEY`.
It accepts a visible owning window, a trusted absolute helper path, and Desktop's canonical
local profile home. It opens the vault after Electron is ready, checks the existing record,
and starts one owned Windows Forms prompt with an empty masked field. No renderer, preload,
or worker API provides the value. The helper's arguments name only the owner window, profile
label, and add/replace mode. The returned key travels over the helper's bounded private output
pipe; Electron returns only a status to its caller. Cancellation, helper failure, or window
close does not write a key. Before a successful write, main checks that the original directory
still resolves to the same identity.

The vault now derives its profile key namespace from the canonical Windows directory's
volume/file identity (`dev:ino`), not its path. The identity survives a directory rename and
changes when that directory is deleted and recreated at the same path. Canonical-path checks
reject symlink/junction profile homes and unsupported zero file IDs. This prevents a new
profile at a reused path from selecting the old profile's DPAPI records. It is an identity
continuity check, not protection against malware running as the same Windows user. The vault
also exposes a profile-scoped purge operation that removes only that profile's ciphertext
and interrupted-write files. The Desktop hook snapshots the local identity before the
backend call and purges when the response names that path and the original directory no
longer occupies it. It does not use DPAPI or act on remote connections. Vault reads and
writes refuse stale directory bindings; a renamed profile opens a fresh binding to the same
identity. CLI deletion outside Desktop and crash recovery for orphaned ciphertext are not
covered by this hook.

The helper and main clear mutable byte buffers; Windows controls, .NET, and JavaScript may
still retain transient copies in process memory. On November 30, 2026, an interactive Windows
fixture compiled and ran the real prompt and verified native masking, first save, replacement,
cancellation, owner close, unavailable helper, and no change to a second local profile. It
used real Electron DPAPI and only synthetic values. The opt-in test is
`ARO_NATIVE_PROVIDER_PROMPT_TEST=1` with
`node --test apps/desktop/electron/provider-key-entry.spec.mjs`.

## Profile transfer policy (Gate A, partial)

The profile-local OpenAI deny marker is not ownership proof; Electron checks the
DPAPI records independently. The marker, `.env` lock, and vault record directory
are never ordinary profile-transfer payload. Profile cloning holds the source
`.env` lock and refuses a marked source. Archive restore and legacy directory copy
refuse recognized managed targets; fresh imports do not adopt another profile's
marker or ciphertext. Restoring ZIP dotenv data rechecks under the destination
`.env` lock. Files and configs outside the known profile paths, concurrent bulk
transfers, aliases, and ambiguous Windows directory identities still need review.

The cooperating channel and memory-plugin helpers preserve unrelated dotenv bytes
and do not put raw values into the parent env as a side effect. External-secret
publication and cached scoped snapshots exclude the revoked OpenAI slot and its
suffixed names. An already-running process can still hold values in its environment,
client objects or caches: no marker, lock, or filtered loader can revoke its existing
memory. Future activation must stop and verify owned workers or refuse the transition
when any holder cannot be proved current. Do not add plaintext fallback or delete a
marker as a recovery mechanism. See the [audit inventory](../security/public_release_security_audit.md#readerwriter-boundary-inventory--november-30-2026)
for unsupported routes.

## Remaining integration

- **Desktop packaging:** Windows `before-pack.mjs` now compiles
  `electron/native/provider-key-prompt-win.cs` with an already-installed .NET Framework
  compiler and stages `build/provider-key-prompt.exe` as `resources/provider-key-prompt.exe`
  in Windows packages only. A local prepared Windows `--dir` package confirmed the helper
  was included and byte-identical to the build output. The verification package was
  intentionally unsigned (`Get-AuthenticodeSignature: NotSigned`) because Azure signing
  was disabled; signed installer and installed-app upgrade verification remain open.
- **Settings activation:** resolve the packaged helper and canonical local worker home in
  trusted Electron main code. Add an authorized, status-only Settings action only after the
  activation gates are ready. The helper is not yet reachable from the product.
- **Profile deletion verification:** the post-success purge is connected to local
  registered REST, legacy REST, and direct-stdio routes. Generic renderer RPC cannot call
  the worker's internal REST handler. The routing and filesystem tests are separate;
  still verify the whole lifecycle in the installed app, including transport switching.
- **Enablement scope:** before supplying the vault in product launches, audit model switching,
  alternate provider aliases, auxiliary inference and subprocess paths. Define how those
  paths report an unavailable protected credential instead of reintroducing a legacy key source.
  Do not populate the general profile secret map or alter prompt, history, or tool schemas to
  convey credentials. Verify the supported modes and paths using installed Desktop builds.
- **Migration:** the bounded offer/readback acknowledgment was tested through a private
  pipe between an owned Python fixture and real Electron main. Python retains the original
  bytes after conflict, corruption, or lost acknowledgment, and rejects a stale reply or
  changed file identity. The fixture owns its profile directories; the shared app writer is now coordinated, but other writers still do not hold
  the lock and could race between recheck and atomic replacement. Production
  startup must route the exchange before dotenv, fail closed for protected slots, and hold
  exclusive profile-write ownership through cleanup. Never put migration frames on the
  worker's general diagnostic/event stream.

The existing OLYQA Cloud worker-to-main token request is a useful transport precedent, not a
provider-key endpoint. Remote and shared workers do not automatically get a local Windows
vault capability. Exclusive write ownership and a policy for other legacy stores must land
before this path is enabled. The vault is an at-rest protection mechanism, not a new
sandbox boundary. See [secrets and configuration](../security/SECRETS_AND_CONFIGURATION.md).
