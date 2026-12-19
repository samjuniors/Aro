"""Fail-closed exact-profile process ownership preflight for SEC-01 credential transitions.

Implements the pre-transition process census, canonical profile binding, versioned
lease-claim proof, owned-worker exit verification, and post-lease re-enumeration
contract specified in ``docs/security/SEC-01-process-ownership-preflight-2026-12-02.md``.
Does not activate Gate A/Gate B or terminate unrelated processes.
"""

from __future__ import annotations

from contextlib import ExitStack, contextmanager, closing
from dataclasses import dataclass
import os
from pathlib import Path
import re
import shlex
import sqlite3
import sys
import time
from typing import Any, Callable, Iterable, Iterator, Sequence

from aro_bootstrap import SEC01_LEASE_PROTOCOL_VERSION
from aro_cli.profile_env_transaction import profile_env_transaction
from aro_cli.profile_lease import (
    ProfileLeaseError,
    canonical_profile_identity,
    exclusive_profile_lease,
    verify_process_lease_claim,
)

_PYTHON_STEM_RE = re.compile(r"^(?:pythonw?|pypy)(?:\d+(?:\.\d+)*)?$")
_ARO_BIN_STEMS = frozenset({"aro", "hermes", "aro-agent", "hermes-agent", "aro-acp", "hermes-acp", "olyqa", "olyqa-agent", "olyqa-acp"})
_UV_STEMS = frozenset({"uv", "uvx"})
_NODE_STEMS = frozenset({"electron", "node", "nodejs"})
_SHELL_STEMS = frozenset({"sh", "bash", "dash", "zsh", "pwsh", "powershell", "cmd"})
_KERNEL_VIRTUAL_NAMES = frozenset({"", "System Idle Process", "System", "Registry", "Secure System", "MemCompression"})
_ARO_NODE_TOKENS = frozenset({"olyqa", "olyqa.exe", "aro", "aro.exe", "aro_bridge", "aro_bridge.daemon", "electron", "electron.exe"})
_ARO_MODULE_TOKENS = frozenset({
    "aro_cli",
    "aro_cli.main",
    "hermes_cli",
    "hermes_cli.main",
    "aro_bootstrap",
    "hermes_bootstrap",
    "tui_gateway",
    "tui_gateway.entry",
    "tui_gateway.server",
    "tui_gateway.compute_host",
    "gateway.run",
    "run_agent",
    "run_agent.py",
    "cli.py",
    "batch_runner",
    "batch_runner.py",
    "cron.scheduler",
    "acp_adapter",
    "acp_adapter.entry",
    "aro_bridge",
    "aro_bridge.daemon",
    "provider_key_migration",
    "provider_key_migrate_entry",
    "aro_cli.provider_key_migrate_entry",
})
_INSTALLER_TOKENS = frozenset({"install.sh", "setup-olyqa.sh", "setup-aro.sh", "stage2-hook.sh", "install.ps1"})
_ARO_ENV_KEYS = ("HERMES_HOME", "SEC01_LEASE_PROTO", "HERMES_SPAWN", "HERMES_DESKTOP", "HERMES_PROFILE")


@dataclass(frozen=True)
class ProcessBlocker:
    """One process or holder preventing an exclusive credential transition."""

    pid: int
    create_time: float | None
    exe: str
    reason_code: str
    detail: str
    protocol: str | None = None
    profile_home: str | None = None


@dataclass(frozen=True)
class VerifiedCandidateProcess:
    """A live candidate process positively bound to a different non-multiplexed profile."""

    pid: int
    create_time: float
    exe: str
    cmdline: tuple[str, ...]
    protocol: str
    profile_home: Path
    profile_identity: tuple


@dataclass(frozen=True)
class OwnedWorkerHandle:
    """Explicitly tracked worker handle owned by the transition caller."""

    pid: int
    create_time: float
    profile_home: Path | None = None


@dataclass(frozen=True)
class TransitionPreflightResult:
    """Snapshot produced by a clean pre-lease and post-lease transition census."""

    target_home: Path
    target_identity: tuple
    verified_candidates: tuple[VerifiedCandidateProcess, ...]


class TransitionPreflightBlocked(RuntimeError):
    """Raised whenever any unknown, legacy, mixed-version, racing, or same-profile process exists."""

    def __init__(self, reason_code: str, message: str, blockers: Sequence[ProcessBlocker] = ()):
        super().__init__(message)
        self.reason_code = reason_code
        self.blockers = tuple(blockers)


def _exe_stem(exe: str) -> str:
    # Split on both separators so a Windows-shaped path classifies the same on every host
    # (``Path`` on POSIX keeps backslashes inside the name), matching _normalized_token_set.
    name = str(exe).replace("\\", "/").rsplit("/", 1)[-1].lower()
    if name.endswith(".exe"):
        name = name[:-4]
    return name


def _is_windows_kernel_virtual(proc: Any, pid: int, exe: str) -> bool:
    if sys.platform != "win32":
        return False
    if pid in (0, 4):
        return True
    try:
        ppid = proc.ppid()
    except Exception:
        return False
    if ppid != 4:
        return False
    try:
        name = proc.name() or ""
    except Exception:
        name = ""
    return exe in _KERNEL_VIRTUAL_NAMES and name in _KERNEL_VIRTUAL_NAMES


def _tokenize_cmdline(cmdline: Sequence[str] | str) -> list[str]:
    if isinstance(cmdline, str):
        try:
            return shlex.split(cmdline, posix=os.name != "nt")
        except ValueError:
            return cmdline.split()
    return [str(part) for part in cmdline if part is not None]


def _normalized_token_set(tokens: Sequence[str]) -> set[str]:
    out: set[str] = set()
    for tok in tokens:
        cleaned = tok.strip("\"'").replace("\\", "/").lower()
        if not cleaned:
            continue
        out.add(cleaned)
        out.add(cleaned.rsplit("/", 1)[-1])
    return out


def _looks_like_aro_script_or_module(tokens: Sequence[str]) -> bool:
    norm = _normalized_token_set(tokens)
    for item in norm:
        if item in _ARO_MODULE_TOKENS or item in _ARO_BIN_STEMS or item in _INSTALLER_TOKENS:
            return True
        if any(item.endswith(f"/{mod}") or item.startswith(f"{mod}.") for mod in _ARO_MODULE_TOKENS):
            return True
    return False


def _looks_like_installer_shell(tokens: Sequence[str], environ: dict[str, str]) -> bool:
    if any(environ.get(key) for key in _ARO_ENV_KEYS):
        return True
    norm = _normalized_token_set(tokens)
    if any(tok in norm for tok in _INSTALLER_TOKENS):
        return True
    return _looks_like_aro_script_or_module(tokens)


def _looks_like_aro_node(exe: str, tokens: Sequence[str], environ: dict[str, str]) -> bool:
    if any(environ.get(key) for key in _ARO_ENV_KEYS):
        return True
    exe_low = exe.replace("\\", "/").lower()
    if any(part in exe_low for part in ("/aro/", "/aro.exe", "/apps/desktop/")):
        return True
    norm = _normalized_token_set(tokens)
    return any(
        tok in _ARO_NODE_TOKENS or any(marker in tok for marker in ("aro_bridge", "apps/desktop", "aro-runtime", "provider-key"))
        for tok in norm
    )


def _is_under_prefix(path_str: str, prefix: Path | None) -> bool:
    if not path_str or prefix is None:
        return False
    try:
        resolved = Path(path_str).resolve()
        resolved.relative_to(prefix.resolve())
        return True
    except (OSError, ValueError):
        return False


def _extract_profile_flag(tokens: Sequence[str]) -> str | None:
    for idx, token in enumerate(tokens):
        if token in ("--profile", "-p") and idx + 1 < len(tokens):
            return tokens[idx + 1]
        if token.startswith("--profile="):
            return token.split("=", 1)[1]
    return None


def _resolve_candidate_profile_home(
    tokens: Sequence[str],
    environ: dict[str, str],
) -> tuple[Path | None, str | None]:
    """Return ``(resolved_home, error_reason)`` for a candidate process without touching secrets."""
    from hermes_constants import get_default_hermes_root

    raw_env_home = environ.get("HERMES_HOME")
    env_home = Path(raw_env_home).expanduser() if raw_env_home else Path(get_default_hermes_root())
    flag_profile = _extract_profile_flag(tokens)
    if flag_profile is None:
        return env_home, None
    try:
        from aro_cli.profiles import get_profile_dir

        flag_home = Path(get_profile_dir(flag_profile))
    except Exception:
        return None, "ambiguous_profile_binding"
    if raw_env_home:
        try:
            if flag_home.resolve() != env_home.resolve():
                return None, "ambiguous_profile_binding"
        except OSError:
            return None, "ambiguous_profile_binding"
    return flag_home, None


def _is_multiplex_candidate(tokens: Sequence[str], environ: dict[str, str]) -> bool:
    from aro_cli.update_cmd_windows import _hermes_holder_subcommand
    from gateway.status import looks_like_gateway_command_line

    joined = " ".join(tokens)
    if looks_like_gateway_command_line(joined):
        return True
    norm = _normalized_token_set(tokens)
    if "gateway.run" in norm:
        return True
    subcommand = _hermes_holder_subcommand(joined)
    if subcommand in {"serve", "dashboard"} and "--isolated" not in tokens:
        return True
    if environ.get("HERMES_MULTIPLEX_ACTIVE") == "1":
        return True
    return False


def _default_process_iter() -> Iterable[Any]:
    try:
        import psutil  # type: ignore
    except Exception as exc:
        raise TransitionPreflightBlocked(
            "census_unavailable",
            f"Process census unavailable (psutil import failed): {exc}",
        ) from exc
    return psutil.process_iter()


def _trusted_pid_set(
    own_pid: int,
    trusted_pids: Iterable[tuple[int, float]] | Iterable[int],
    proc_map: dict[int, float | None],
) -> set[int]:
    skip = {own_pid}
    for entry in trusted_pids:
        if isinstance(entry, tuple):
            t_pid, t_create = int(entry[0]), float(entry[1])
            live_ct = proc_map.get(t_pid)
            if live_ct is not None and abs(live_ct - t_create) < 2.0:
                skip.add(t_pid)
        else:
            skip.add(int(entry))
    return skip


def _is_python_or_aro_candidate(stem: str) -> bool:
    return bool(_PYTHON_STEM_RE.match(stem) or stem in _ARO_BIN_STEMS or stem in _UV_STEMS)


def _check_profile_local_holders(
    target_home: Path,
    *,
    own_pid: int,
    ignored_pids: set[int],
) -> list[ProcessBlocker]:
    """Check profile-local PID/session/cron/ledger holders without mutating files."""
    from aro_cli.active_sessions import _prune_dead, _read_entries
    from aro_cli.process_identity import LEDGER_FILENAME, _pid_alive_matches, _read_ledger
    from gateway.control_socket import identify_gateway
    from gateway.status import _pid_exists, get_process_start_time, get_running_pid_identity_strict
    from hermes_constants import get_default_hermes_root

    blockers: list[ProcessBlocker] = []
    gw_pid_info = get_running_pid_identity_strict(target_home / "gateway.pid")
    if gw_pid_info is not None:
        pid = int(gw_pid_info[0])
        if pid not in ignored_pids and pid != own_pid:
            blockers.append(
                ProcessBlocker(pid, None, "", "same_profile_gateway", f"Live gateway.pid owner ({pid}) for {target_home}.")
            )
    gw_ctrl = identify_gateway(target_home)
    if gw_ctrl is not None:
        pid = gw_ctrl.get("pid")
        if isinstance(pid, int) and pid not in ignored_pids and pid != own_pid:
            blockers.append(
                ProcessBlocker(pid, None, "", "same_profile_gateway", f"Live gateway control socket ({pid}) for {target_home}.")
            )
    sessions = _prune_dead(_read_entries(target_home / "runtime" / "active_sessions.json", strict=True), strict=True)
    for entry in sessions:
        pid = entry.get("pid")
        if isinstance(pid, int) and pid not in ignored_pids and pid != own_pid:
            blockers.append(
                ProcessBlocker(
                    pid,
                    entry.get("create_time"),
                    "",
                    "same_profile_session",
                    f"Active chat session ({pid}) still holds {target_home}.",
                )
            )
    cron_db = target_home / "cron" / "executions.db"
    if cron_db.exists():
        try:
            with closing(sqlite3.connect(cron_db.resolve().as_uri() + "?mode=ro", uri=True, timeout=0.25)) as conn:
                conn.row_factory = sqlite3.Row
                rows = conn.execute("SELECT id, pid, process_started_at, handoff_pending FROM executions WHERE status IN ('claimed','running')").fetchall()
        except sqlite3.Error as exc:
            blockers.append(ProcessBlocker(0, None, "", "cron_state_unreadable", f"Cannot inspect cron executions: {exc}"))
        else:
            for row in rows:
                pid = row["pid"]
                if pid in ignored_pids or pid == own_pid:
                    continue
                if row["handoff_pending"] or (
                    isinstance(pid, int)
                    and _pid_exists(pid)
                    and get_process_start_time(pid) in (None, row["process_started_at"])
                ):
                    blockers.append(
                        ProcessBlocker(int(pid or 0), None, "", "same_profile_cron", f"Active cron execution owns {target_home}.")
                    )
    default_root = Path(get_default_hermes_root(home=target_home)).resolve()
    ledger_rows = _read_ledger(default_root / LEDGER_FILENAME)
    if ledger_rows is None:
        blockers.append(
            ProcessBlocker(0, None, "", "spawn_ledger_corrupt", f"Unreadable spawn ledger at {default_root / LEDGER_FILENAME}.")
        )
    else:
        for row in ledger_rows:
            pid = row.get("pid")
            if not isinstance(pid, int) or pid <= 0 or pid in ignored_pids or pid == own_pid:
                continue
            if _pid_alive_matches(pid, row.get("create_time")) is False:
                continue
            row_home = row.get("hermes_home")
            isolated = bool(row.get("isolated"))
            purpose = str(row.get("purpose") or "")
            if not row_home:
                same_home = True
            else:
                try:
                    same_home = canonical_profile_identity(row_home, ensure_dir=False) == canonical_profile_identity(
                        target_home, ensure_dir=False
                    )
                except ProfileLeaseError:
                    same_home = True
            if same_home or (purpose in {"serve", "dashboard", "gateway"} and not isolated):
                blockers.append(
                    ProcessBlocker(
                        pid,
                        row.get("create_time"),
                        "",
                        "spawn_ledger_holder",
                        f"Spawn ledger records live '{purpose}' holder ({pid}).",
                        profile_home=row_home,
                    )
                )
    return blockers


def _inspect_live_processes(
    target_home: Path,
    target_identity: tuple,
    *,
    process_iter_fn: Callable[[], Iterable[Any]],
    project_root: Path | None,
    own_pid: int,
    trusted_pids: Iterable[tuple[int, float]] | Iterable[int],
    challenge_fn: Callable[[VerifiedCandidateProcess], bool] | None,
) -> tuple[list[VerifiedCandidateProcess], list[ProcessBlocker]]:
    from hermes_constants import project_venv_dir

    root = Path(project_root) if project_root is not None else Path(__file__).resolve().parent.parent
    venv_dir = project_venv_dir(root)
    raw_procs = list(process_iter_fn())

    create_times: dict[int, float | None] = {}
    for proc in raw_procs:
        try:
            pid = int(proc.pid)
            create_times[pid] = float(proc.create_time())
        except Exception:
            continue
    skip_pids = _trusted_pid_set(own_pid, trusted_pids, create_times)

    verified: list[VerifiedCandidateProcess] = []
    blockers: list[ProcessBlocker] = []
    pending_unleased: list[tuple[int, float, str, list[str], dict[str, str]]] = []
    children_by_ppid: dict[int, list[int]] = {}
    for proc in raw_procs:
        try:
            ppid = int(proc.ppid())
            children_by_ppid.setdefault(ppid, []).append(int(proc.pid))
        except Exception:
            continue

    for proc in raw_procs:
        try:
            pid = int(proc.pid)
        except Exception:
            blockers.append(ProcessBlocker(0, None, "", "inaccessible_process", "Process PID unreadable."))
            continue
        if pid in skip_pids:
            continue
        try:
            exe = proc.exe() or ""
        except Exception as exc:
            if _is_windows_kernel_virtual(proc, pid, ""):
                continue
            if exc.__class__.__name__ == "NoSuchProcess":
                continue
            blockers.append(ProcessBlocker(pid, None, "", "inaccessible_executable", f"Cannot inspect executable for PID {pid}."))
            continue
        if not exe:
            if _is_windows_kernel_virtual(proc, pid, exe):
                continue
            blockers.append(ProcessBlocker(pid, None, "", "unknown_executable", f"Process PID {pid} has no executable path."))
            continue
        if _is_windows_kernel_virtual(proc, pid, exe):
            continue

        stem = _exe_stem(exe)
        is_py_aro = _is_python_or_aro_candidate(stem)
        is_node = stem in _NODE_STEMS
        is_shell = stem in _SHELL_STEMS
        if not (is_py_aro or is_node or is_shell):
            continue

        try:
            create_time = float(proc.create_time())
        except Exception as exc:
            if exc.__class__.__name__ == "NoSuchProcess":
                continue
            blockers.append(ProcessBlocker(pid, None, exe, "inaccessible_process", f"Cannot inspect creation time for PID {pid}."))
            continue
        try:
            raw_cmdline = proc.cmdline()
        except Exception as exc:
            if exc.__class__.__name__ == "NoSuchProcess":
                continue
            blockers.append(ProcessBlocker(pid, create_time, exe, "inaccessible_cmdline", f"Cannot read command line for PID {pid}."))
            continue
        if not raw_cmdline:
            blockers.append(ProcessBlocker(pid, create_time, exe, "unknown_cmdline", f"Candidate PID {pid} has an empty command line."))
            continue
        tokens = _tokenize_cmdline(raw_cmdline)
        try:
            environ = dict(proc.environ())
        except Exception as exc:
            if exc.__class__.__name__ == "NoSuchProcess":
                continue
            blockers.append(ProcessBlocker(pid, create_time, exe, "inaccessible_environ", f"Cannot read environment for PID {pid}."))
            continue

        if is_shell:
            if _looks_like_installer_shell(tokens, environ):
                blockers.append(
                    ProcessBlocker(pid, create_time, exe, "installer_or_shell_holder", f"Shell/installer process PID {pid} may access profile dotenv.")
                )
            continue

        if is_node and not is_py_aro:
            if _looks_like_aro_node(exe, tokens, environ):
                blockers.append(
                    ProcessBlocker(pid, create_time, exe, "desktop_or_bridge_holder", f"Desktop/Node process PID {pid} must stop before transition.")
                )
            continue

        in_aro_tree = _is_under_prefix(exe, root) or _is_under_prefix(exe, venv_dir)
        is_aro_candidate = (
            stem in _ARO_BIN_STEMS
            or in_aro_tree
            or _looks_like_aro_script_or_module(tokens)
            or any(environ.get(k) for k in _ARO_ENV_KEYS)
        )
        if not is_aro_candidate:
            continue

        proto = str(environ.get("SEC01_LEASE_PROTO") or "").strip()
        if not proto:
            pending_unleased.append((pid, create_time, exe, tokens, environ))
            continue
        if proto != SEC01_LEASE_PROTOCOL_VERSION:
            blockers.append(
                ProcessBlocker(
                    pid,
                    create_time,
                    exe,
                    "mixed_version_worker",
                    f"Mixed-version worker PID {pid} uses protocol {proto!r} (expected {SEC01_LEASE_PROTOCOL_VERSION!r}).",
                    protocol=proto,
                )
            )
            continue
        if _is_multiplex_candidate(tokens, environ):
            blockers.append(
                ProcessBlocker(
                    pid,
                    create_time,
                    exe,
                    "multiplex_host_active",
                    f"Multi-profile host PID {pid} must stop before transition.",
                    protocol=proto,
                )
            )
            continue

        proc_home, home_err = _resolve_candidate_profile_home(tokens, environ)
        if home_err or proc_home is None:
            blockers.append(
                ProcessBlocker(
                    pid,
                    create_time,
                    exe,
                    home_err or "ambiguous_profile_binding",
                    f"Worker PID {pid} has an ambiguous profile binding.",
                    protocol=proto,
                )
            )
            continue
        try:
            proc_identity = canonical_profile_identity(proc_home, ensure_dir=False)
        except ProfileLeaseError as exc:
            blockers.append(
                ProcessBlocker(
                    pid,
                    create_time,
                    exe,
                    "ambiguous_profile_identity",
                    f"Cannot verify profile identity for PID {pid}: {exc}",
                    protocol=proto,
                    profile_home=str(proc_home),
                )
            )
            continue
        if proc_identity == target_identity:
            blockers.append(
                ProcessBlocker(
                    pid,
                    create_time,
                    exe,
                    "same_profile_worker",
                    f"Worker PID {pid} is still bound to target profile {target_home}.",
                    protocol=proto,
                    profile_home=str(proc_home),
                )
            )
            continue

        claim = verify_process_lease_claim(
            proc_home,
            pid,
            create_time=create_time,
            exe=exe,
            expected_protocol=SEC01_LEASE_PROTOCOL_VERSION,
        )
        if claim is None:
            blockers.append(
                ProcessBlocker(
                    pid,
                    create_time,
                    exe,
                    "unverified_lease_claim",
                    f"Worker PID {pid} lacks an active OS-locked lease claim for {proc_home}.",
                    protocol=proto,
                    profile_home=str(proc_home),
                )
            )
            continue

        candidate = VerifiedCandidateProcess(
            pid=pid,
            create_time=create_time,
            exe=exe,
            cmdline=tuple(tokens),
            protocol=proto,
            profile_home=proc_home,
            profile_identity=proc_identity,
        )
        if challenge_fn is not None:
            try:
                ok = bool(challenge_fn(candidate))
            except Exception as exc:
                blockers.append(
                    ProcessBlocker(
                        pid,
                        create_time,
                        exe,
                        "challenge_failed",
                        f"Versioned challenge failed for PID {pid}: {exc}",
                        protocol=proto,
                        profile_home=str(proc_home),
                    )
                )
                continue
            if not ok:
                blockers.append(
                    ProcessBlocker(
                        pid,
                        create_time,
                        exe,
                        "challenge_failed",
                        f"Versioned challenge rejected PID {pid}.",
                        protocol=proto,
                        profile_home=str(proc_home),
                    )
                )
                continue
        verified.append(candidate)

    verified_by_pid = {c.pid: c for c in verified}
    for pid, create_time, exe, tokens, environ in pending_unleased:
        child_pids = children_by_ppid.get(pid, ())
        child = verified_by_pid.get(child_pids[0]) if len(child_pids) == 1 else None
        is_trampoline = False
        if child is not None and create_time <= child.create_time and tokens[1:] == list(child.cmdline)[1:]:
            launcher_home, launcher_err = _resolve_candidate_profile_home(tokens, environ)
            if not launcher_err and launcher_home is not None:
                try:
                    is_trampoline = canonical_profile_identity(launcher_home, ensure_dir=False) == child.profile_identity
                except ProfileLeaseError:
                    is_trampoline = False
        if is_trampoline and child is not None:
            verified.append(
                VerifiedCandidateProcess(
                    pid=pid,
                    create_time=create_time,
                    exe=exe,
                    cmdline=tuple(tokens),
                    protocol=child.protocol,
                    profile_home=child.profile_home,
                    profile_identity=child.profile_identity,
                )
            )
        else:
            blockers.append(
                ProcessBlocker(
                    pid,
                    create_time,
                    exe,
                    "legacy_unleased_worker",
                    f"Legacy/unleased worker PID {pid} lacks SEC01_LEASE_PROTO={SEC01_LEASE_PROTOCOL_VERSION}.",
                )
            )

    return verified, blockers


def _verify_owned_workers_exited(
    owned_workers: Sequence[OwnedWorkerHandle],
    *,
    stop_owned_worker: Callable[[OwnedWorkerHandle], None] | None,
    exit_timeout: float,
    process_iter_fn: Callable[[], Iterable[Any]],
) -> None:
    if not owned_workers:
        return
    if stop_owned_worker is None:
        raise TransitionPreflightBlocked(
            "owned_workers_running",
            "Owned workers remain active and no stop callback was provided.",
            [ProcessBlocker(w.pid, w.create_time, "", "owned_workers_running", "Owned worker active.") for w in owned_workers],
        )
    for worker in owned_workers:
        stop_owned_worker(worker)

    deadline = time.monotonic() + max(0.0, float(exit_timeout))
    while True:
        live_map: dict[int, float] = {}
        for proc in process_iter_fn():
            try:
                live_map[int(proc.pid)] = float(proc.create_time())
            except Exception:
                continue
        remaining = [
            w for w in owned_workers
            if w.pid in live_map and abs(live_map[w.pid] - float(w.create_time)) < 2.0
        ]
        if not remaining:
            return
        if time.monotonic() >= deadline:
            raise TransitionPreflightBlocked(
                "worker_exit_timeout",
                f"Owned worker(s) {[w.pid for w in remaining]} did not exit within {exit_timeout:.1f}s.",
                [
                    ProcessBlocker(
                        w.pid,
                        w.create_time,
                        "",
                        "worker_exit_timeout",
                        f"Owned worker PID {w.pid} failed to exit before transition timeout.",
                    )
                    for w in remaining
                ],
            )
        time.sleep(0.05)


def preflight_profile_transition(
    target_home: str | Path,
    *,
    owned_workers: Sequence[OwnedWorkerHandle] = (),
    stop_owned_worker: Callable[[OwnedWorkerHandle], None] | None = None,
    exit_timeout: float = 5.0,
    trusted_pids: Iterable[tuple[int, float]] | Iterable[int] = (),
    challenge_fn: Callable[[VerifiedCandidateProcess], bool] | None = None,
    process_iter_fn: Callable[[], Iterable[Any]] | None = None,
    project_root: Path | None = None,
    current_pid: int | None = None,
) -> TransitionPreflightResult:
    """Stop owned workers (if supplied) and prove no blocking/unknown process holds *target_home*."""
    resolved_home = Path(target_home).expanduser().resolve()
    try:
        target_identity = canonical_profile_identity(resolved_home, ensure_dir=False)
    except ProfileLeaseError as exc:
        raise TransitionPreflightBlocked("profile_identity_invalid", str(exc)) from exc

    iter_fn = process_iter_fn or _default_process_iter
    own_pid = os.getpid() if current_pid is None else int(current_pid)

    _verify_owned_workers_exited(
        owned_workers,
        stop_owned_worker=stop_owned_worker,
        exit_timeout=exit_timeout,
        process_iter_fn=iter_fn,
    )

    ignored_local = {int(w.pid) for w in owned_workers}
    for t in trusted_pids:
        ignored_local.add(int(t[0]) if isinstance(t, tuple) else int(t))

    local_blockers = _check_profile_local_holders(resolved_home, own_pid=own_pid, ignored_pids=ignored_local)
    if local_blockers:
        raise TransitionPreflightBlocked(local_blockers[0].reason_code, local_blockers[0].detail, local_blockers)

    verified, blockers = _inspect_live_processes(
        resolved_home,
        target_identity,
        process_iter_fn=iter_fn,
        project_root=project_root,
        own_pid=own_pid,
        trusted_pids=trusted_pids,
        challenge_fn=challenge_fn,
    )
    if blockers:
        raise TransitionPreflightBlocked(blockers[0].reason_code, blockers[0].detail, blockers)

    return TransitionPreflightResult(
        target_home=resolved_home,
        target_identity=target_identity,
        verified_candidates=tuple(verified),
    )


@contextmanager
def exclusive_profile_transition(
    target_home: str | Path,
    *,
    owned_workers: Sequence[OwnedWorkerHandle] = (),
    stop_owned_worker: Callable[[OwnedWorkerHandle], None] | None = None,
    exit_timeout: float = 5.0,
    trusted_pids: Iterable[tuple[int, float]] | Iterable[int] = (),
    challenge_fn: Callable[[VerifiedCandidateProcess], bool] | None = None,
    process_iter_fn: Callable[[], Iterable[Any]] | None = None,
    project_root: Path | None = None,
    current_pid: int | None = None,
    lease_timeout: float = 0.0,
) -> Iterator[TransitionPreflightResult]:
    """Acquire exclusive OS lease + dotenv transaction and double-check census invariants."""
    resolved_home = Path(target_home).expanduser().resolve()
    iter_fn = process_iter_fn or _default_process_iter
    own_pid = os.getpid() if current_pid is None else int(current_pid)

    initial = preflight_profile_transition(
        resolved_home,
        owned_workers=owned_workers,
        stop_owned_worker=stop_owned_worker,
        exit_timeout=exit_timeout,
        trusted_pids=trusted_pids,
        challenge_fn=challenge_fn,
        process_iter_fn=iter_fn,
        project_root=project_root,
        current_pid=own_pid,
    )
    pass1_by_pid = {c.pid: c.create_time for c in initial.verified_candidates}

    with ExitStack() as stack:
        try:
            lease_identity = stack.enter_context(
                exclusive_profile_lease(resolved_home, ensure_dir=False, timeout=lease_timeout)
            )
        except ProfileLeaseError as exc:
            raise TransitionPreflightBlocked("exclusive_lease_blocked", str(exc)) from exc
        if lease_identity != initial.target_identity:
            raise TransitionPreflightBlocked(
                "profile_identity_changed",
                f"Target profile identity changed before exclusive lock for {resolved_home}.",
            )
        stack.enter_context(profile_env_transaction(resolved_home / ".env"))

        # Re-enumerate under the still-held exclusive lease to catch racing launches and PID reuse.
        recheck = preflight_profile_transition(
            resolved_home,
            trusted_pids=trusted_pids,
            challenge_fn=challenge_fn,
            process_iter_fn=iter_fn,
            project_root=project_root,
            current_pid=own_pid,
        )
        for cand in recheck.verified_candidates:
            prev_ct = pass1_by_pid.get(cand.pid)
            if prev_ct is None:
                raise TransitionPreflightBlocked(
                    "process_launched_during_scan",
                    f"New candidate process PID {cand.pid} appeared during transition census.",
                    (ProcessBlocker(cand.pid, cand.create_time, cand.exe, "process_launched_during_scan", "Launched during scan."),),
                )
            if abs(cand.create_time - prev_ct) >= 2.0:
                raise TransitionPreflightBlocked(
                    "pid_reused_during_transition",
                    f"Candidate PID {cand.pid} was reused during transition census.",
                    (ProcessBlocker(cand.pid, cand.create_time, cand.exe, "pid_reused_during_transition", "PID reused during scan."),),
                )
        yield recheck
        try:
            after_identity = canonical_profile_identity(resolved_home, ensure_dir=False)
        except ProfileLeaseError as exc:
            raise TransitionPreflightBlocked("profile_identity_changed", str(exc)) from exc
        if after_identity != initial.target_identity:
            raise TransitionPreflightBlocked(
                "profile_identity_changed",
                f"Target profile identity changed during transition for {resolved_home}.",
            )
