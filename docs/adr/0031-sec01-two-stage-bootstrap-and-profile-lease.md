# ADR-0031: SEC-01 Two-Stage Bootstrap, Deferred Dotenv Hydration, and Per-Stable-Profile Reader Lease Foundation

- **Status:** Accepted for foundation implementation (2026-12-03, owner approved `"OK START"`); **Gate A remains INACTIVE, Gate B and production migration remain DISABLED**.
- **Date:** 2026-12-03
- **Extends:** `docs/security/SEC-01-process-ownership-preflight-2026-12-02.md`
- **Ownership:** Aro / samjuniors

## Context

`docs/security/SEC-01-process-ownership-preflight-2026-12-02.md` established two structural blockers preventing safe credential transition:

1. Six core Python modules (`aro_cli/main.py`, `tui_gateway/server.py`, `gateway/run.py`, `run_agent.py`, `cli.py`, and `aro_cli/doctor.py`) execute `load_hermes_dotenv()` at **module import time**, hydrating `.env` and external secret sources into process memory before CLI `--profile` resolution completes, before multi-profile hosts enumerate `_servable_profile_homes()`, and before any per-profile reader lease can be acquired.
2. Aro supports multi-profile hosts (`gateway.run`, `aro_cli/web_server.py`, `tui_gateway.server`) that dynamically add and unserve profile homes and delegate turns to child processes (`tui_gateway.compute_host`, `aro_bridge.daemon`). Therefore, ownership leasing must be **per stable canonical profile directory identity**, not per executable or launch home alone.

Per `PROGRAM.md §12`, altering core Python startup and credential-loading order requires an explicit Architecture Decision Record.

## Decision

We adopt the two-stage bootstrap, deferred dotenv hydration, and per-stable-profile reader lease foundation:

1. **Stage 1 — Stdlib registration (`aro_bootstrap` / `hermes_bootstrap`):**
   - Preserve stdlib-only execution in `aro_bootstrap.py`. Export `SEC01_LEASE_PROTOCOL_VERSION = "1"` (`HERMES_SEC01_LEASE_PROTO=1` in process environment upon bootstrap entry execution) without importing heavy YAML/config/secret modules or reading `.env`, `.op.env`, `auth.json`, or vault providers.
   - Support non-secret parent lease-descriptor metadata validation when present, never trusting renderer or CLI string names as security proof of exclusive directory ownership.

2. **Eliminate module-import-time `load_hermes_dotenv()` across the six core modules:**
   - Remove top-level side-effect `load_hermes_dotenv()` calls from:
     - `aro_cli/main.py` (formerly line 709) -> move behind Stage 2 profile override & reader lease acquisition in `_ensure_cli_runtime_env_loaded()` (called at startup in `main()` before `install_truststore()`, fast-serve/fast-chat dispatch, or config loading; early non-secret helpers fall back safely without reading secrets).
     - `tui_gateway/server.py` (formerly line 53) -> move to `ensure_launch_env_loaded()` invoked from `tui_gateway/entry.py::main()`, `tui_gateway/server.py` startup paths, and dynamic `_profile_home()` registration after acquiring the profile reader lease.
     - `gateway/run.py` (formerly line 1575) -> move to `_ensure_gateway_env_loaded()` invoked from `GatewayRunner` startup / `main()` after acquiring launch/default/servable profile reader leases.
     - `run_agent.py` (formerly line 123) -> move to `ensure_agent_env_loaded()` invoked in `main()` and at the start of `AIAgent.__init__()` after acquiring the target profile's reader lease.
     - `cli.py` (formerly line 338) -> replace module-global import-time dotenv/config load with lazy/explicit initialization (`get_cli_config()` / `_ensure_cli_initialized()`) triggered in `cli.py::main()` and library callers after acquiring the profile reader lease, preserving attribute compatibility for `cli.CLI_CONFIG` via module `__getattr__` where tests/callers read it after setup.
     - `aro_cli/doctor.py` (formerly line 20) -> move into `run_doctor()` before running `DOCTOR_CHECKS`.

3. **Shared OS-level per-stable-profile reader lease (`aro_cli/profile_lease.py`):**
   - Key active leases by canonical directory identity (`(volume_serial, file_index_high, file_index_low)` on Windows via `GetFileInformationByHandle` and `(st_dev, st_ino)` on POSIX), failing closed when a target directory handle cannot be safely inspected.
   - Coordinate via a safe regular-file lock target inside the profile home (`<profile_home>/.profile-reader.lock`, validated with symlink/reparse checks analogous to `aro_cli/profile_env_transaction.py`).
   - Support **shared concurrent readers** (`LockFileEx` shared mode on Windows / `fcntl.flock(LOCK_SH | LOCK_NB)` on POSIX) vs **exclusive coordinator acquisition** (`try_exclusive_profile_lease`, non-blocking `LOCKFILE_EXCLUSIVE_LOCK` / `LOCK_EX`).
   - Maintain per-process reference-counted lease handles with idempotent `acquire_profile_reader_lease(home)`, `acquire_profile_reader_leases(homes)`, `release_profile_reader_lease(home)`, and `atexit` cleanup.

4. **Multiplex, child-spawn, and direct-reader boundaries:**
   - **Multiplex startup (`gateway/run.py`, `aro_cli/web_server.py`):** Acquire reader leases for `_servable_profile_homes()` / `_multiplex_profile_homes()` before hydrating secrets or starting adapters.
   - **Hot-add & unserve (`gateway/run_profile_reconcile.py`):** Acquire the added profile's reader lease before `_start_one_profile_adapters` (rolling back the lease if startup fails before serving); in `_unserve_profile()`, evict `auxiliary_client` cache for `home` and release the profile reader lease strictly **after** `release_profile_log_handlers(home)` in a `finally` block.
   - **Compute host (`tui_gateway/compute_host.py`, `tui_gateway/host_supervisor.py`):** Acquire reader lease on turn/control profile home binding before hydrating secrets or building agents, and release cached profile leases on session eviction/shutdown.
   - **Direct `os.getenv` bypass cleanup & child scrub:** Route `aro_cli/cli_init_mixin.py` (`OPENROUTER_API_KEY` / `OPENAI_API_KEY`) and `aro_cli/models.py` (`OPENAI_BASE_URL` / `OPENAI_API_KEY` / `CUSTOM_API_KEY` / `OPENROUTER_API_KEY`) through `agent.secret_scope.get_secret` / `get_secret_or_env` so revoked or unleased legacy slots cannot bypass scope; scrub provider API env keys (`OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`, etc.) from inherited `process.env` in `apps/desktop/electron/aro-ipc.ts` when spawning `aro_bridge.daemon`.

## Consequences & Holds

- Importing `aro_cli.main`, `hermes_cli.main`, `tui_gateway.server`, `gateway.run`, `run_agent`, `cli`, or `aro_cli.doctor` no longer reads `.env` or external vaults as an import side effect.
- Existing tests that patch `load_hermes_dotenv` or set `HERMES_HOME` after importing an entry module work cleanly without stale import-time env capture.
- **Safety holds remain in force:** Gate A stays **INACTIVE**, Gate B and automatic/production legacy key migration remain **DISABLED**. `try_exclusive_profile_lease()` and exclusive migration remain un-wired in production Electron/CLI flows until full VM census and Gate A verification pass.
