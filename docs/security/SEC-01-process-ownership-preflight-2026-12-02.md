# SEC-01 process-ownership preflight — 2026-12-02

Status: **BLOCKED for implementation as a complete security barrier; Gate A remains inactive.**
This is a source-backed design finding, not a claim that process exclusion is implemented.

## Verified source findings (Windows checkout, 2026-12-02)

- `apps/desktop/electron/main.ts` constructs the production `createAroRuntimeSupervisor` and returns worker specs with command, cwd and a profile-scoped `HERMES_HOME`. It does not set `readProviderKey`, import the vault, install an ownership handshake, or wire the legacy migration.
- `apps/desktop/electron/aro-runtime-supervisor.ts` tracks only children spawned by that supervisor instance. Its stop promise prevents a racing start through that instance; it cannot see a worker launched by another app instance, CLI, old runtime, shell or independent service.
- `apps/desktop/electron/aro-runtime-adapter.ts` creates a direct stdio worker with `python -u -m tui_gateway.entry`; profile selection is inherited through `HERMES_HOME`, not a versioned process-ownership protocol.
- `apps/desktop/electron/provider-key-profile-identity.mjs` binds a vault record to a canonical directory identity. It proves a directory identity, not the identity, version or liveness of a process using that directory.
- `apps/desktop/electron/provider-key-pipe.ts` and `tui_gateway/provider_key_pipe.py` implement a private pipe protocol, but normal Desktop startup does not enable the capability. The Python migration helper's `migrate_legacy_provider_keys()` has no production caller in the source inventory; only its helper definition and test fixtures are present.
- `aro_cli/profile_env_transaction.py` explicitly coordinates cooperating writers only. It does not stop or identify readers and independent processes.
- `docs/security/public_release_security_audit.md` already classifies pre-transition workers, independent workers and mixed-version processes as A4 blockers.

## Why a process-list preflight alone is unsafe

A process snapshot is inherently a point-in-time observation. A worker can start after enumeration and before the credential cleanup unless every supported launch authority participates in a common exclusion protocol. A profile path or `HERMES_HOME` value is not proof of the directory's stable file identity; a command line is not a trustworthy ownership handshake; PID alone can be reused. A process whose command line, executable identity, profile binding, version or liveness cannot be read must be treated as unknown, not ignored.

A named mutex or dotenv writer lock alone is insufficient: old and independent launchers do not necessarily acquire it, and the dotenv lock coordinates cooperating writers rather than readers. Killing a process based only on a matching executable name or command line risks terminating unrelated user work and is not an acceptable fallback.

## Required contract before implementation can authorize transition

1. **One launch authority:** all supported OLYQA Desktop worker launches for the affected profile must acquire a shared OS-level per-profile transition lease before spawn and hold it until confirmed process exit. The migration coordinator must acquire the same lease exclusively. Define behavior for old installed versions that do not participate; until they are retired or positively quiesced, transition is refused.
2. **Stable profile binding:** derive canonical profile directory identity in the trusted parent, bind it to the lease and worker handshake, and revalidate it immediately before cleanup. Do not accept renderer-supplied paths, mutable profile names or command-line claims as authority.
3. **Process proof:** for every candidate process, obtain a stable process handle / creation identity, executable identity and a bounded versioned challenge-response tied to the profile identity. A process that cannot be positively classified, or that uses an unsupported/mixed protocol version, blocks transition. Never kill unrelated processes.
4. **No launch gap:** prove that no supported launcher can create a worker between census and cleanup. A process snapshot plus an advisory mutex that old launchers ignore does not satisfy this requirement.
5. **End-to-end ordering:** exclusive lease → candidate inventory and proof → stop all owned workers → verify every process handle has exited → re-enumerate under the still-held lease → migrate/import/readback → remove legacy entries → release lease. Any timeout, enumeration failure, changed profile identity, unknown process or lost acknowledgment leaves legacy data unchanged and the gate closed.
6. **Tests:** synthetic Windows processes for same profile, different profile, unknown command line, missing executable metadata, inaccessible process, PID reuse, mixed version, old launcher, racing start, process exit timeout, and a process launched during the scan. Run in a disposable Windows VM with no production profiles or credentials.

## Current disposition

No shared process-lease, census, or migration activation code was added: the source does not yet provide the launch authority needed to make a process census race-free. A separate in-process supervisor stop/start race was corrected on 2026-12-02 (see the OLYQA agent handoff); this does not identify or exclude independent processes. Do not wire the dormant migration or protected pipe into normal startup. Keep Gate A inactive, Gate B and installed upgrade disabled, and production migration prohibited. Next work is to finish the credential-consumer entrypoint/import-order inventory, then design the shared per-profile OS lease and legacy-version retirement/quiescence policy as an explicit architecture decision. Only after that contract is complete should implementation and process-census tests begin.

## Follow-up architecture audit: multiplexed profile hosts

The first lease sketch must not be implemented as a single mutex keyed only to the process launch home. A further live-source audit on 2026-12-02 found that OLYQA supports hosts that serve multiple profile homes in one process and can add/remove served profiles while running:

- `tui_gateway/launch_profile_policy.py::_servable_profile_homes()` enumerates the launch home plus every servable named profile. `activate_multi_profile_hosting_eagerly()` activates this topology at startup.
- `gateway/run_profile_reconcile.py::reconcile_served_profiles()` re-enumerates the set and hot-adds/removes profiles on a 30-second watcher or control-socket request.
- `GatewayProfileReconcileMixin::_apply_profile_changes()` currently starts adapters for newly added profiles before publishing the served set; `_unserve_profile()` performs asynchronous teardown and releases profile-scoped state/log/MCP resources.
- `gateway/run_adapters.py::_record_served_profiles()` records the set after adapter startup. It is not itself an adequate pre-use lease boundary.

Therefore the lease contract must be **per stable profile identity, held by every process while that process can read/use that profile**, not one lease per executable or launch home. Initial host startup must acquire the complete initial served-profile lease set before any adapter, MCP discovery, secret hydration or credential-consuming work. Hot-add must acquire and validate the profile lease before `_start_one_profile_adapters`; failed acquisition must refuse serving that profile. Unserve must stop admission, complete adapter/MCP/agent teardown, then release that profile lease as the final step. A migration coordinator obtains an exclusive transition lease for that identity and may proceed only after all reader leases have drained; timeout/unknown legacy process means refuse.

OLYQA currently allows more than one process topology (Desktop direct stdio, CLI/TUI, serve/dashboard multiplexer, and compatibility gateway). The architecture must enumerate all credential-consuming entrypoints and make them participate. A process that cannot participate (older install, external/independent launcher, unsupported platform, unreadable profile identity) remains an unconditional migration blocker. Merely locking the launch profile, adding a mutex to `tui_gateway.entry`, or checking the served-profile registry after adapter startup is not sufficient.

**Required implementation order:** inventory and map all credential-consuming process entrypoints; define a cross-process per-profile reader lease / exclusive migration lease protocol and version negotiation; integrate acquisition before each entrypoint can hydrate/read credentials; integrate dynamic hot-add/unserve boundaries; then add the exclusive migration coordinator. Keep migration disabled until every supported reader participates and a legacy-runtime retirement/quiescence policy is tested. Windows-specific kernel objects may be prototyped, but must not be treated as portable or complete without matching behavior/tests on every supported platform.
## Credential-consumer entrypoint inventory — 2026-12-02

This is a first-pass source inventory, not proof of exhaustive coverage. Search was restricted to runtime packages (`aro_cli`, `agent`, `gateway`, `tui_gateway`, `tools`, Desktop Electron) and focused on actual secret readers and runtime entrypoints rather than every setup/UI reference to a credential variable.

### Shared credential read surfaces

- `agent/secret_scope.py::get_secret()` and its scoped resolver are the central profile-aware secret read surface used across the Python runtime. `aro_cli/config.py` wraps/forwards secret access. These are important enforcement points but are too late to acquire a process lease if imports or earlier bootstrap already read credentials.
- `aro_cli/env_loader.py::load_hermes_dotenv()` loads profile `.env` and external secret sources into process-global environment and maintains per-profile snapshots for multiplexing. It is a direct credential hydration boundary, not just configuration parsing. Lease must be acquired before this loader can hydrate a profile.
- `agent/credential_pool.py` resolves environment, env-file and other credential candidates for provider clients; `agent/anthropic_credentials.py` also has direct environment/secret fallbacks. These are lower-level consumers and should not each independently acquire process leases; their owning runtime must hold a reader lease for the full lifetime of cached credentials/clients.
- `tui_gateway/provider_key_pipe.py` and `agent`'s pipe client are a separate parent-mediated OpenAI-key path. The stdio entrypoint can bind the pipe only after startup imports; Desktop's production worker spec currently does not pass the pipe capability, so it does not constitute a process-wide ownership protocol.

### Runtime entrypoint families and candidate earliest seams

| Runtime family | Source evidence | Earliest candidate lease seam | Coverage / risk |
| --- | --- | --- | --- |
| Desktop local worker | `apps/desktop/electron/main.ts` builds worker spec; `apps/desktop/electron/aro-runtime-adapter.ts` launches `python -u -m tui_gateway.entry`; `tui_gateway/entry.py` imports `tui_gateway.server` (which loads dotenv and runtime modules) before `main()` executes. | Parent must acquire lease for the exact selected profile before spawn; pass a non-secret lease capability/descriptor to child. Child validates/joins before importing `tui_gateway.server`. | Existing production path has no `readProviderKey` capability and no lease handshake. Need trace all Desktop worker spec paths, not just the main supervisor. |
| Standalone CLI/TUI | `aro_cli/main.py::main()` and `tui_gateway/entry.py`; common config/env imports may happen during module import before command dispatch. | A bootstrap module invoked before importing `aro_cli.main`/`tui_gateway.server`, after profile selection but before `load_hermes_dotenv` or any secret read. | Need inspect console-script wrappers and command aliases to prove every installed invocation reaches this bootstrap. |
| Gateway/dashboard/serve | `aro_cli/gateway.py`, `aro_cli/web_server.py`, `aro_cli/web_server_gateway.py`; `gateway/run.py` plus `gateway/run_profile_reconcile.py` supports dynamic multi-profile serving. | Acquire a set of per-profile leases after served-profile resolution but before dotenv/source hydration, adapter/MCP startup or credential consumers. Hot-add must acquire before `_start_one_profile_adapters`; unserve releases only after full teardown. | One process can own multiple profile identities; a single launch-home lease is insufficient. |
| Direct API / web / auxiliary workers | `aro_cli/web_routers/*`, `gateway/platforms/*`, `agent/*`, `tools/*` contain credential reads and may run embedded in a parent server or be spawned independently. | Determine whether each is always hosted under an already leased process or can be launched as a standalone process. Standalone paths require bootstrap lease; embedded paths inherit the host's held lease. | Current inventory does not yet establish the complete parent/child ownership graph. |
| Background helpers and subprocesses | `aro_cli/local_runtime/*`, `dashboard_procs.py`, `gateway_windows.py`, `web_server_gateway.py`, `agent/proxy_sources/*`, `agent/lsp/*`, other worker spawn sites. | Classify each child by whether it can independently read profile credentials or merely receives a narrowly scoped credential value from a leased parent. | Must not automatically lease every subprocess; classify data access and lifetime. A child receiving credential material may need to extend/retain parent lease or use a brokered capability. |

### Important ordering observation

`tui_gateway/entry.py` imports `tui_gateway.server` before it enters `main()`. Its own comments note the server import loads dotenv and may run credential helpers. The optional provider-key pipe stdin isolation occurs before that import, but its request handler/pipe binding is installed only later in `main()` after `gateway.ready` and other startup work. Therefore a future lease handshake must be in a minimal bootstrap imported before `server`, and the parent must acquire the profile lease before spawning. Adding the lease only inside `main()` or immediately before `ProviderKeyPipe(...)` is too late.

### Inventory completeness gaps (must close before coding the lease)

1. Enumerate all installed Python console scripts and module launchers (`pyproject.toml`, generated entrypoint wrappers, Electron source/bundled/WSL/SSH worker paths) and map them to the earliest imported project module.
2. Trace `load_hermes_dotenv()` callers and external secret-source hydration paths, including import-time loads, project `.env`, `.op.env`, managed env, 1Password/Bitwarden and credential-pool fallback.
3. Classify direct `os.environ` provider reads and client constructors that cache credentials, especially `agent/credential_pool.py`, `agent/anthropic_credentials.py`, `aro_cli/models.py`, `runtime_provider*`, provider adapters and tool backends.
4. Trace each child spawn and decide whether it inherits credential values, can read the profile itself, or can outlive its parent. Include restart/update/dashboard/serve helpers and cross-platform paths.
5. Trace gateway multiplexing from initial served-profile enumeration through hot-add and full teardown, including failure/rollback paths. Lease release must be last and must happen even when startup partially fails.
6. Decide and document which process types are outside the supported OLYQA credential boundary. If they can access legacy `.env` files or provider keys, they remain migration blockers until retired or positively quiesced.

No code was changed during this inventory. It is not exhaustive enough to implement a universal bootstrap safely. The lease protocol must not be added at only one of the seams above.
### Follow-up: concrete installed entrypoints and dotenv import sites

Further inspection of `pyproject.toml` and live source identified these installed console-script targets:

- `olyqa` → `aro_cli.main:main`
- `hermes` (compatibility alias) → `hermes_cli.main:main`
- `aro-agent` / `hermes-agent` → `agent.legacy_cli:main`
- `aro-acp` / `hermes-acp` → `acp_adapter.entry:main`

These targets are not interchangeable: the lease bootstrap must be reached before their credential-capable import graphs, or a legacy alias remains a bypass. The installed wrappers generated by the packaging tool also need verification, not just source-level module entrypoints.

Concrete dotenv/hydration callsites found in this pass:

- `aro_cli/main.py` calls `load_hermes_dotenv()` around line 709, after early bootstrap and profile/startup setup. It must be proven that no earlier imported module reads a provider credential.
- `tui_gateway/server.py` calls `load_hermes_dotenv()` at module import (around line 53). `tui_gateway/entry.py` imports `server` before `main()`, so a lease bootstrap must precede this import.
- `gateway/run.py` loads launch-profile dotenv around lines 1575/1585 and hydrates served-profile secret sources around line 1810. The latter must run only after leases for all selected profiles are acquired.
- Additional callsites include `aro_cli/doctor.py`, `dump.py`, `mcp_config.py`, `plugins.py`, `web_server_profiles.py`, `tui_gateway/compute_host.py`, `tui_gateway/model_switch.py`, `tools/browser_tool_lifecycle.py`, `tools/mcp_tool_discovery.py` and `tools/mcp_tool_config.py`. Each must be classified as a standalone entrypoint, an embedded call under an already leased host, or a non-runtime/admin path.

Desktop's current `main.ts` worker spec constructs a profile-specific `HERMES_HOME` and sanitized environment, then returns command/cwd/env. There is no per-profile lease acquisition or lease descriptor in this spec. The exact insertion point is in the parent before worker spawn, with a child-side minimal bootstrap that validates the capability before importing `tui_gateway.server`.

Important: do not solve this by placing a lease only around `load_hermes_dotenv()`. Credential clients and cached values can outlive that call; the reader lease must be held for the lifetime of the process/profile runtime, or a well-defined child lease must outlive any child that can still use credentials.
### Follow-up: canonical bootstrap and actual credential-bearing imports

Source review found an existing common early bootstrap, `aro_bootstrap.py` (with `hermes_bootstrap.py` as a compatibility facade). It is intentionally stdlib-only, imported before project-heavy modules, and already hardens import paths / Windows process setup. This is the natural candidate integration point for a future lightweight lease protocol, but it is **not currently a lease manager** and does not know a fully resolved profile set in all launch modes.

Entrypoint import ordering is materially different:

- `aro_cli.main:main`: `aro_cli/main.py` imports `hermes_bootstrap` first, then `_early_recovery`, `_subprocess_compat`, `_startup_fast`, and a large CLI import graph; `load_hermes_dotenv()` is later (~709). Profile/command selection and any profile switch must be traced to prove the identity available at the earliest point.
- `agent.legacy_cli:main`: `agent/legacy_cli.py` imports bootstrap first, but imports `run_agent` only after parsing. `run_agent.py` itself loads dotenv at module import (~123), so the legacy agent needs a lease before that import, not merely before `run()`.
- `acp_adapter.entry:main`: bootstrap first; `_load_env()` is called from runtime flow, so the lease must be acquired before `_load_env()` and held through the ACP server lifetime. Check/setup/version one-shot modes should be classified separately.
- `tui_gateway.entry`: bootstrap and stdin isolation first, then imports `tui_gateway.server` before `main()`. Server import loads dotenv (~53). The child-side lease validation must happen before the server import.
- `gateway.run`: imports bootstrap first, but loads launch-home dotenv (~1575/1585) at module import, before `GatewayRunner.run()` performs multi-profile setup and calls `set_multiplex_active(True)` (~1883). Served-profile leases therefore cannot be deferred until the current multiplex activation point; startup needs a pre-hydration profile enumeration/lease boundary.

`agent.secret_scope.set_multiplex_active(True)` is a context/isolation guard, not a cross-process reader lease. Its activation in the gateway occurs after module-level dotenv hydration; it cannot be repurposed as the process ownership lock.

### Design consequence

Do not add a blocking lease acquisition to `aro_bootstrap` that guesses the profile from `HERMES_HOME`: CLI active-profile resolution and gateway multi-profile serving can change/expand the set later. A safe design likely needs a two-stage protocol: (1) a minimal bootstrap establishes a process registration/control channel before any credential-capable imports; (2) the trusted runtime resolves its exact profile set and atomically upgrades/registers the full per-profile reader lease set before any dotenv/provider secret hydration. But no credential read may occur in the gap, and the parent/child Desktop path must establish the child's lease before the child imports `server`. If the architecture cannot guarantee that ordering for a legacy entrypoint, it remains a migration blocker rather than silently falling back.

Current inventory is still source-level, not an exhaustive dynamic import-graph proof. Next audit must trace active-profile resolution, gateway served-profile enumeration timing, all direct `run_agent` imports and all module-level dotenv readers. Do not implement until those ordering constraints can be expressed as a testable bootstrap contract.
### Follow-up: exact profile resolution and multi-home startup ordering

Further inspection confirms the profile-set resolver itself is not a trivial early-bootstrap operation. `tui_gateway.launch_profile_policy._servable_profile_homes()` calls `profiles_to_serve(multiplex=True, include_standalone=True, include_parked=True)`, filters by servable identity, and adds the launch home. This imports profile policy modules and depends on the canonical default root; it is not safe to duplicate in the stdlib-only bootstrap.

`gateway.run` has an import-time launch-home `.env` hydration before `GatewayRunner` exists. Later `load_gateway_config_for_runner()` probes multiplex mode and flips `agent.secret_scope` multiplex-active before its scoped default-config reload. `GatewayRunner.__init__` then sets the multiplex flag again, while `_start_secondary_profile_adapters()` iterates `_multiplex_profile_homes(config)` and starts secondary adapters. This ordering means a process lease for the entire served set must be acquired before the import-time launch `.env` load, but the authoritative served set currently becomes available only after config resolution. A two-stage protocol needs a safe preflight that can enumerate candidates without secret hydration and atomically upgrade/validate them before any `.env` or provider credential access; otherwise the gateway must fail closed for migration and cannot claim lease coverage.

`tui_gateway.server` has a related dynamic boundary: it loads launch-home dotenv at import; later `_register_served_profile()` activates multiplex secret scope only when it first sees a secondary home. The first secondary must acquire its per-profile lease before it is registered or any profile-scoped adapter/client/MCP operation is allowed. Existing `activate_multi_profile_hosting()` only flips an in-process secret-scope flag.

Do not confuse the current gateway runtime/status locks or `profile_env_transaction` with this protocol. They solve different coordination problems and do not fence every credential reader across processes.

## Closure of the six inventory completeness gaps — 2026-12-03

Exhaustive source audit across `pyproject.toml`, `aro_cli`, `hermes_cli`, `agent`, `gateway`, `tui_gateway`, `acp_adapter`, `cron`, `aro_bridge`, `tools`, `plugins`, `scripts`, `docker`, and `apps/desktop/electron` closes all six inventory gaps from §Inventory completeness gaps above. **Gate A remains inactive; Gate B, installed upgrade, and production migration remain disabled.**

### 1. Installed entrypoints, launchers, active-profile resolution & `run_agent` import graph

| Entrypoint / Launcher | Source Location | Earliest Project Imports & Profile Resolution | Import-Time Dotenv / Secret Hydration |
| --- | --- | --- | --- |
| `olyqa` (`aro_cli.main:main`) | `pyproject.toml:567`, `aro_cli/main.py:16-710` | `hermes_bootstrap` → `_early_recovery` → `_subprocess_compat` → `_startup_fast` → `_suppress_mouse_residue_early()` (reads `HERMES_HOME`/default `config.yaml` `display.interface`, lines 245-326) → imports 62 `aro_cli.subcommands.*` modules (lines 344-406; verified zero top-level imports of `config`/`env_loader`/`auth`/`run_agent`) → `_apply_profile_override()` at line 662 (`-p` → `HERMES_HOME` in `profiles/` → sticky `active_profile`, skipped if `_under_gateway_supervisor`, `is_desktop_ssh_backend_argv`, or `_s6_supervised_gateway_run`) → `hermes pm` exits at line 676 | **Yes — line 709** (`load_hermes_dotenv(project_env=PROJECT_ROOT / ".env")`), runs at module import before `_try_fast_serve_launch()` (line 3206) or any subcommand dispatch |
| `hermes` (`hermes_cli.main:main`) | `pyproject.toml:571`, `hermes_cli/main.py:1-5` | Compatibility wrapper: directly executes `from aro_cli.main import main` **without** its own `hermes_bootstrap` guard (causes 3 failures in `tests/test_hermes_bootstrap.py`) | Inherits `aro_cli/main.py:709` |
| `aro-agent` / `hermes-agent` (`agent.legacy_cli:main`) | `pyproject.toml:568,572`, `agent/legacy_cli.py:14-78` | `hermes_bootstrap` → `_early_recovery` → parses argv (`_build_parser` imports `aro_cli` version metadata only) → lazy `from run_agent import main` at line 78 | Deferred until `run_agent` import at line 78; then `run_agent.py:123` hydrates immediately |
| `aro-acp` / `hermes-acp` (`acp_adapter.entry:main`) | `pyproject.toml:569,573`, `acp_adapter/entry.py:14-86` | `hermes_bootstrap` + `harden_import_path()` → `_early_recovery` → `hermes_constants.get_hermes_home` → `_parse_args` | Deferred to `_load_env()` (line 86) in runtime path; `--version`/`--check` skip dotenv |
| `python -m tui_gateway.entry` | `tui_gateway/entry.py:6-28`, `tui_gateway/server.py:29-53` | `hermes_bootstrap` + `harden_import_path()` → `detach_windows_worker_stdin()` (if `PIPE_ARG`) → imports `tui_gateway.server` at **line 28** | **Yes — `tui_gateway/server.py:53`** (`load_hermes_dotenv` at module import before `main()`) |
| `python -m tui_gateway.compute_host` | `tui_gateway/compute_host.py:9-27`, `tui_gateway/host_supervisor.py:331-342` | `hermes_bootstrap` only under `__main__`; spawned with `{**hermes_subprocess_env(inherit_credentials=True), **os.environ, **self.env}` | Lazy on turn/control dispatch via `server.py` / `_profile_runtime_scope` / `hydrate_profile_secret_sources` |
| `python -m gateway.run` | `gateway/run.py:8-47, 1570-1575, 6023-6050` | `hermes_bootstrap` → imports `agent.*`, `aro_cli.config`, `gateway.turn_executor` → `_hermes_home = get_process_hermes_home()` | **Yes — `gateway/run.py:1575`** at module import, BEFORE `main()`, `register_self("gateway")`, `load_gateway_config_for_runner()`, and `set_multiplex_active(True)` |
| `python run_agent.py` | `run_agent.py:11-24, 119-123` | `hermes_bootstrap` → `_early_recovery` (if not `hermes_cli.main`) → `get_hermes_home()` | **Yes — `run_agent.py:123`** at module import (also triggered at import by `batch_runner.py:33`, and lazily by `cli_*_mixin`, `oneshot.py`, `prompt_size.py`, `gateway/run.py:970`, `gateway/run_turn.py`, `tui_gateway/methods_prompt.py`, `cron/scheduler.py:2577`, `acp_adapter/session.py:502`, `tools/delegate_tool.py:219`) |
| `python cli.py` | `cli.py:6, 333-338` | `hermes_bootstrap` → `aro_cli.cli_*_mixin`, `cli_shutdown`, `cli_render` | **Yes — `cli.py:338`** at module import |
| `python batch_runner.py` | `batch_runner.py:11, 33` | `hermes_bootstrap` → `from run_agent import AIAgent` at line 33 | **Yes — via `run_agent.py:123`** at module import; spawns `multiprocessing.Pool` workers |
| `python -m cron.scheduler` | `cron/scheduler.py:1568, 2424, 2577, 4408` | Standalone ticker or in-process under gateway/web_server | Per-job in `_run_no_agent_job` (1568) and `_reload_dotenv_and_publish_delivery_target` (2424); lazy `run_agent` import (2577) |
| `python -m aro_bridge.daemon` | `aro_bridge/daemon.py:1-441`, `apps/desktop/electron/aro-ipc.ts:43-80` | Stdlib-only JSONL stdio daemon (`aro.jsonl/1`) | None from `~/.hermes/.env`; receives `--api-key`/`--base-url` args and inherits Electron `process.env` (`aro-ipc.ts:77`) |
| Desktop Electron workers | `apps/desktop/electron/main.ts:12477, 12948, 19085-19170`, `aro-runtime-adapter.ts`, `remote-lifecycle.ts`, `windows-remote-lifecycle.ts` | (1) `aroRuntimeSupervisor` → `python -u -m tui_gateway.entry` (`profileBackendParentEnv`, `HERMES_HOME: profileHome`); (2) Primary/pool `hermes serve` / `dashboard --no-open` (`profileBackendParentEnv`, `HERMES_DESKTOP_READY_FILE`); (3) POSIX/Windows SSH remote `--isolated --port 0`; (4) `aro_bridge.daemon` | Triggers child Python entrypoints above; no lease handshake or descriptor in any worker spec today |

**Matcher gap found (must close before any process census):** `aro_cli/update_cmd_windows.py:253-256` (`_hermes_holder_subcommand`) only recognizes `aro_cli.main`, `aro_cli/main.py`, `hermes`, and `hermes.exe`. It returns `None` for `python -m hermes_cli.main ...` and `olyqa`/`aro.exe`, causing 5 failures in `tests/aro_cli/test_process_identity_canonical_matchers.py` and leaving compatibility/rebranded launchers invisible to holder scans.

### 2. Complete `load_hermes_dotenv()` & external secret-source hydration callers

- **Module-import-time hydrators (run before subcommand/multiplex lease checks):** `aro_cli/main.py:709`, `tui_gateway/server.py:53`, `gateway/run.py:1575`, `run_agent.py:123`, `cli.py:338`, `aro_cli/doctor.py:20`.
- **Runtime / per-turn / reload / admin callers:**
  - `gateway/run.py:1585` (`_reload_runtime_env_preserving_config_authority`: skipped when `is_multiplex_active()`, still runs single-profile).
  - `gateway/run.py:1810` (`_load_profile_secret_scope` → `hydrate_profile_secret_sources` + `build_profile_secret_scope`).
  - `tui_gateway/model_switch.py:77` (`_profile_runtime_scope_tokens` → `hydrate_profile_secret_sources`).
  - `tools/mcp_tool_discovery.py:117` (`_owner_secret_mapping` → `hydrate_profile_secret_sources`).
  - `aro_cli/plugins.py:1446` (`_refresh_secret_sources_after_discovery` → `reset_secret_source_cache` + `load_hermes_dotenv` + `refresh_installed_secret_scope`).
  - `aro_cli/dump.py:280`, `aro_cli/mcp_config.py:408`, `aro_cli/send_cmd.py:175` (direct `_load_dotenv_with_fallback` outside multiplex), `acp_adapter/entry.py:86`, `cron/scheduler.py:1568, 2424`.
  - `aro_cli/profile_channels.py:214` (direct `dotenv_values` read for channel keys).
- **Persistence / cache behavior (`aro_cli/env_loader.py:34-65, 493-570`):** Single-profile loads write `.env`, `.op.env`, `project_env`, external sources, and `managed_env` into `os.environ` (stripping revoked `OPENAI_API_KEY` forms at 517/570), and cache external secrets in `_SECRET_SOURCE_VALUES_BY_HOME` / `_SECRET_SOURCE_RESTORE_BY_HOME` / `_SECRET_SOURCE_WRITES_BY_HOME`. Keys loaded into `os.environ` stay in memory for the process lifetime even after `.env` changes on disk.

### 3. Direct `os.environ` provider reads & client credential caches

| Surface | Observed Behavior / Gap | Lifetime & Risk |
| --- | --- | --- |
| `aro_cli/cli_init_mixin.py:191-197` | Direct `os.getenv("OPENROUTER_API_KEY")` and `os.getenv("OPENAI_API_KEY")` before `_ensure_runtime_credentials()` | Bypasses `secret_scope.get_secret()` and `legacy_slot_revoked` during agent init |
| `aro_cli/models.py:1309, 1460, 1502-1504` | Direct `os.getenv("OPENAI_BASE_URL")`, `os.getenv("OPENAI_API_KEY")`, `os.getenv("CUSTOM_API_KEY")`, `os.getenv("OPENROUTER_API_KEY")` in `_openai_discovery_base_url`, `_openai_catalog`, `_custom_catalog` | Bypasses `secret_scope` and `legacy_slot_revoked` during model catalog discovery |
| `tools/tts_streaming.py:270-272` | Constructs `openai.OpenAI(api_key=..., base_url=get_env_value("OPENAI_BASE_URL"))` directly | Needs explicit refusal/pipe alignment if OpenAI audio is ever allowed on managed profiles |
| `agent/video_gen_provider.py:245` | Constructs `openai.OpenAI(api_key=self._api_key(), base_url=self._base_url())` | Unreviewed against `ProtectedOpenAIKey` / managed slot refusal |
| `agent/bedrock_adapter.py:212`, `aro_cli/runtime_provider_backends.py:238`, `agent/vertex_adapter.py:129` | Direct `os.environ.get("AWS_BEARER_TOKEN_BEDROCK")` and `os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")` | Non-OpenAI providers, but illustrates ambient `os.environ` reliance in multiplex/long-lived processes |
| `aro_cli/doctor_live.py:27`, `aro_cli/doctor_config.py:242`, `aro_cli/dump.py:206`, `aro_cli/setup_tts.py:254`, `aro_cli/status.py:88`, `aro_cli/model_setup_flows*.py` | Read `OPENAI_API_KEY` / `OPENAI_BASE_URL` via env/dotenv helpers for diagnostics/setup | Must route through status-only vault policy once enabled |
| `agent/auxiliary_client.py:5802-5804, 6121-6133` | `_client_cache` retains up to 64 live `OpenAI`/`Anthropic` SDK clients + `httpx` transports keyed by `(home, provider, ..., pool_digest)` | Outlives `.env` edits until `shutdown_cached_clients()` or eviction |
| `agent/client_lifecycle.py:67-100`, `agent/agent_runtime_helpers.py:1940-2067`, `gateway/run.py:50-51` | `AIAgent.client`, `_anthropic_client`, `_client_kwargs`, and per-request slots cache resolved keys; `gateway` `_agent_cache` retains up to 128 agents for 1h idle TTL | Outlives `.env` edits; `OpenAI()`/`Anthropic()` with `api_key=None` would fall back to `os.environ` unless explicitly prevented |
| `tui_gateway/launch_profile_policy.py:30-43` | `_snapshot` freezes `dict(os.environ)` once on first `activate_multi_profile_hosting()` | Retains launch credentials in memory for server lifetime |

### 4. Child spawn inheritance & lifetime classification

| Spawn Path | Env & Credential Inheritance | Lifetime vs Parent | Lease Requirement |
| --- | --- | --- | --- |
| Desktop → `tui_gateway.entry` (`main.ts:19085`) | `profileBackendParentEnv` + `HERMES_HOME: profileHome` | Tied to supervisor, but can survive unclean parent exit if stop fails | Parent acquires profile reader lease pre-spawn; passes non-secret descriptor; child validates before `tui_gateway.server` import |
| Desktop → `hermes serve` / `dashboard` (`main.ts:12477, 12948`) | `profileBackendParentEnv` (drops launch dotenv keys only for foreign profiles; keeps shell exports) + `HERMES_DASHBOARD_SESSION_TOKEN` | Long-lived (primary/attached can outlive window or be pooled) | Must hold reader lease(s) for `_servable_profile_homes()` (host mode) or target profile (`--isolated`/pool) |
| Desktop → `aro_bridge.daemon` (`aro-ipc.ts:77`) | Inherits `{ ...process.env, PYTHONPATH }` + optional `--api-key` | Tied to Electron IPC session | Scrub provider env vars from inherited `process.env`; stdlib-only, does not read `~/.hermes/.env` |
| Serve/TUI → `tui_gateway.compute_host` (`host_supervisor.py:331`) | `{**hermes_subprocess_env(inherit_credentials=True), **os.environ, **self.env}` + per-turn `profile_home` hydration | Persistent child across turns; self-exits on parent death (`_parent_guard_loop`) | **Critical:** must inherit/hold per-profile reader lease for every profile it builds/caches agents for, and evict/release before parent unserves |
| `aro_cli/gateway.py:1058`, `gateway/run_shutdown.py:68` | Detached restart watcher respawns `gateway run` | Deliberately outlives parent | Respawned gateway must execute full Stage 2 lease acquisition and fail closed during exclusive migration |
| `aro_cli/web_server_gateway.py:340` | `_profile_action_environment` scrubs launch dotenv keys + pins `HERMES_HOME` | Detached CLI child | Child runs normal Stage 1+2 CLI lease bootstrap |
| `tools/environments/local.py` (`LocalEnvironment`) | Filtered via `build_subprocess_env` / `strip_launch_profile_env` / `strip_profile_gate_env` | Per-command or `persist_on_release` | Non-Hermes user shell; does NOT hold a Hermes reader lease (must never inherit managed secrets) |
| `tools/mcp_tool_config.py`, `aro_cli/local_runtime/processes.py`, `iron_proxy.py`, `agent/lsp/client.py` | MCP gets `_SAFE_ENV_KEYS` + interpolated server config; `llama-server` strips `*_API_KEY/*_TOKEN/*_SECRET/PASSWORD/*_CREDENTIALS` under `_WindowsJob`; `iron_proxy` uses `_PROXY_SUBPROCESS_ENV_ALLOWLIST` | Managed by parent teardown/job object | Do not read `~/.hermes/.env` directly; parent owns and closes before lease release |
| `tools/delegate_tool.py` / `batch_runner.py` | Subagents run in-process threads (`copy_context()`); `batch_runner` uses `multiprocessing.Pool` | Subagent ≤ parent turn; `Pool` workers live for batch | Threads share parent lease; `batch_runner` pool workers need Stage 2 lease via `run_agent` |

### 5. Gateway & `serve` multiplexing startup, hot-add, unserve & rollback ordering

- **`gateway/run.py`:** Currently hydrates launch `.env` at import (`1575`), then runs `load_gateway_config_for_runner()` (`1860`), `_discover_gateway_mcp_tools` (`5958`), `_run_free_tier_bootstrap` (`run_startup.py:1599`), primary connects (`1618`), and `_start_secondary_profile_adapters` (`run_adapters.py:950`). `_record_served_profiles()` runs **after** adapters start (`997`).
  - **Hot-add (`gateway/run_profile_reconcile.py:94-183`):** `_apply_profile_changes` starts adapters (`148`) before `_record_served_profiles` (`172`); transient failures clear signature/config (`174-179`) for retry. **Lease fix:** acquire target profile's reader lease *before* `_start_one_profile_adapters` (and release immediately on error/rollback if not yet served).
  - **Unserve (`gateway/run_profile_reconcile.py:214-280`):** Cancels reconnect tasks → `_profile_runtime_scope(..., hydrate_secrets=False)` → `_bounded_adapter_teardown` → evicts `_agent_cache` → `close_all_under(home)` → `MemoryStore.release_all_under(home)` → `shutdown_mcp_servers` → `release_profile_log_handlers(home)`. **Lease fix:** also evict `auxiliary_client` cache for `home` and drain/evict `compute_host` sessions for `home`, then release the profile's reader lease strictly **after** `release_profile_log_handlers(home)` in `finally`.
- **`aro_cli/web_server.py` (`serve` / `dashboard`):** Currently imports `load_hermes_dotenv` via `aro_cli/main.py:709` and `tui_gateway/server.py:53` (imported at `web_server.py:231`), and only calls `activate_multi_profile_hosting_eagerly()` at `web_server.py:1631` (end of setup). Dynamic new-profile requests hit `tui_gateway/server.py:571-592` (`_profile_home`). **Lease fix:** acquire reader leases for `_servable_profile_homes()` before import-time hydration, and acquire on dynamic `_profile_home` before `activate_multi_profile_hosting()` / `_served_profile_homes.add(home)`.

### 6. Out-of-boundary / non-participating processes (unconditional migration blockers)

The following process classes cannot hold the OLYQA per-profile OS reader lease and **must block migration** whenever detected or when pointing at an eligible profile:
1. Shell installers, project setup, and container hooks (`scripts/install.sh:769`, `setup-aro.sh:169`, `docker/stage2-hook.sh:20,86`, `install.ps1`).
2. Older/pre-lease OLYQA or Hermes installations (including legacy `dashboard --no-open` / pre-`serve` runtimes tolerated by `apps/desktop/electron/backend-command.ts:5-10`).
3. Processes matching `python -m hermes_cli.main` or `olyqa`/`aro.exe` until `aro_cli/update_cmd_windows.py:253-256` (`_hermes_holder_subcommand`) is updated to recognize them.
4. Unknown/inaccessible OS processes whose executable, cmdline, or profile binding cannot be positively verified (fail closed; never kill).
5. External third-party scripts/tools or legacy `dotenv` consumers accessing `~/.hermes/.env` outside the OLYQA runtime.

## Testable two-stage bootstrap & per-stable-profile lease contract (design spec — NOT active)

Implementation remains **deferred** until the remaining pre-implementation matcher/import-order fixes are scoped cleanly, and **must not activate Gate A/Gate B**:

1. **Eliminate import-time dotenv/secret hydration:** Move `load_hermes_dotenv()` out of module top-level in `aro_cli/main.py:709`, `tui_gateway/server.py:53`, `gateway/run.py:1575`, `run_agent.py:123`, `cli.py:338`, and `aro_cli/doctor.py:20` into explicit post-lease startup hooks; add `import hermes_bootstrap` to `hermes_cli/main.py` and fix `_hermes_holder_subcommand` to match `hermes_cli.main` + `olyqa`/`aro.exe`.
2. **Stage 1 (Stdlib registration in `aro_bootstrap`):** Before any heavy import, record `SEC01_LEASE_PROTO=1`. If spawned with a parent-vouched non-secret lease descriptor (`--lease-fd` / Windows inherited handle + canonical profile ID + protocol version), verify and bind it before `tui_gateway.server` / `run_agent` / `env_loader` can load.
3. **Stage 2 (Secret-free profile resolution → OS lease acquisition → hydration):**
   - Resolve target profile set using **non-secret** inputs only (`_apply_profile_override()` for CLI; `_servable_profile_homes()` reading directory existence and non-secret identity markers for `gateway.run` and `web_server`). Never read `.env`, `.op.env`, `auth.json`, or external secret sources before leases are held.
   - Acquire shared OS per-stable-profile reader lease(s) (keyed by canonical directory identity, e.g. Windows `(dwVolumeSerialNumber, nFileIndexHigh, nFileIndexLow)` / POSIX `(st_dev, st_ino)`). Fail closed if an exclusive migration lease is active.
   - Only after all required reader leases are held: execute `load_hermes_dotenv()`, `hydrate_profile_secret_sources()`, `build_profile_secret_scope()`, and SDK client creation.
   - `compute_host` (`HostSupervisor`) must join/extend the reader lease for every profile it serves and drain/evict its agents before parent unserve releases the lease.
   - `aro_bridge.daemon` (`aro-ipc.ts`) must receive a credential-scrubbed `env` (no ambient `OPENAI_API_KEY`).
   - Direct `os.getenv` provider readers (`cli_init_mixin.py:191`, `models.py:1309,1460,1502`, `tts_streaming.py:270`, `video_gen_provider.py:245`) must route through `secret_scope` / `legacy_slot_revoked`.
4. **Required test gates for the future implementation PR (before Gate A can ever be evaluated):**
   - *Import-order spy test:* importing `aro_cli.main`, `hermes_cli.main`, `tui_gateway.entry`, `gateway.run`, `run_agent`, `cli`, `acp_adapter.entry`, `batch_runner` fails if `load_hermes_dotenv`, `load_env_file`, or `secret_scope.get_secret` executes at import time before Stage 2 lease acquisition.
   - *Multiplex lease lifecycle test:* startup acquires leases for all `_servable_profile_homes()` prior to hydration; hot-add acquires before `_start_one_profile_adapters` and rolls back on `MultiplexConfigError`; `_unserve_profile` releases the lease strictly after `_evict_cached_agent`, `auxiliary_client` eviction, `close_all_under`, `shutdown_mcp_servers`, and `release_profile_log_handlers`.
   - *Direct-reader & cache fencing test:* verify `cli_init_mixin`, `models.py`, `tts_streaming`, `video_gen_provider`, and `aro-ipc.ts` cannot leak or resolve a retired/unleased `OPENAI_API_KEY`.
   - *Matcher & bootstrap parity test:* `test_process_identity_canonical_matchers.py` and `test_hermes_bootstrap.py` pass for both `aro*` and `hermes*` entrypoints.

## Implemented preflight & OS-locked lease claims — 2026-12-03

Status: **Preflight census and OS-locked lease claims implemented and verified locally; Gate A remains INACTIVE, Gate B and production migration remain DISABLED.**

- **`aro_bootstrap.py`:** `register_sec01_bootstrap_protocol()` now publishes `SEC01_LEASE_PROTO=1` into the live Windows PEB via `SetEnvironmentVariableW` (in addition to `os.environ`) without touching `.env` or secrets.
- **`aro_cli/profile_lease.py`:** `acquire_profile_reader_lease()` writes and holds an exclusive OS-locked per-process claim file at `<profile_home>/.profile-reader-claims/<pid>.json` (lock offset `0x40000000`, non-symlink/non-reparse validated, containing `protocol`, `pid`, `create_time`, `profile_identity`, and actual OS image `exe` via `_base_executable`/`psutil.exe()`), released on exit and verified via `verify_process_lease_claim()`. `.profile-reader.lock` and `.profile-reader-claims` are excluded from portable profile transfers in `aro_cli/provider_key_legacy_policy.py::_LOCAL_PROVIDER_STATE`.
- **`aro_cli/provider_key_transition_preflight.py` & `aro_cli/provider_key_migration.py`:** `preflight_profile_transition()` and `exclusive_profile_transition()` implement the fail-closed exact-profile census, kernel virtual exemption, verified Windows venv trampoline handling, profile-local holder checks (`gateway.pid`, `identify_gateway`, `active_sessions.json`, `cron/executions.db`, `spawn-ledger.json`), owned-worker exit verification, exclusive OS lease + `profile_env_transaction` locking, and post-lease re-enumeration (catching launch-during-scan and PID reuse). `migrate_legacy_provider_keys_exclusive()` runs legacy OpenAI cleanup only inside `exclusive_profile_transition()`.
- **Verification (2026-12-03, Windows):** `tests/aro_cli/test_provider_key_transition_preflight.py` (21/21 pass, including real OS subprocesses for same-profile, different-profile, legacy unleased, mixed-version, forged/unlocked claims, racing reader start, exit timeout, and Windows kernel virtual PIDs) as part of the 10-file SEC-01 Python suite (`110 passed, 0 failed, 4 Linux skips`), `check_profile_scope_patterns.py` (`0 findings`), `ruff` (`All checks passed!`), and `apps/desktop/electron/provider-key-vault.spec.mjs` (`5 passed, 0 failed`).