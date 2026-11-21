"""Bounded, profile-owned background Skills Hub installs for Aro direct stdio.

There is deliberately no arbitrary shell/command execution endpoint. A job
invokes the existing scanner-gated installer in its captured profile context,
never with force. Results are in-memory, not durable across worker restarts;
a missing job is an error, never evidence of success.
"""
from __future__ import annotations

import atexit
import contextvars
import secrets
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from hermes_constants import get_hermes_home

_MAX_PENDING = 6
_MAX_HISTORY = 80
_MAX_LINES = 500
_RETENTION_S = 30 * 60
_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="aro-skills-install")
atexit.register(lambda: _pool.shutdown(wait=False, cancel_futures=True))
_guard = threading.RLock()
_jobs: dict[str, dict[str, Any]] = {}


def _owner() -> str:
    """Current RPC's profile home (bound by _scoped_rpc before calling us)."""
    return str(Path(get_hermes_home()).resolve())


class _LogWriter:
    """File-like Rich Console sink, with bounded, streaming log lines."""

    def __init__(self, job: dict):
        self.job = job
        self.pending = ""
        self.encoding = "utf-8"

    def write(self, text: str) -> int:
        if not isinstance(text, str):
            text = str(text)
        with _guard:
            whole = self.pending + text
            parts = whole.split("\n")
            self.pending = parts.pop()[-3000:]
            self.job["lines"].extend(line[:3000] for line in parts)
            self.job["lines"] = self.job["lines"][-_MAX_LINES:]
        return len(text)

    def flush(self) -> None:
        with _guard:
            if self.pending:
                self.job["lines"].append(self.pending[:3000])
                self.job["lines"] = self.job["lines"][-_MAX_LINES:]
                self.pending = ""

    def isatty(self) -> bool:
        return False


def _source_pin(identifier: str) -> str | None:
    prefix = identifier.split("/", 1)[0]
    return prefix if prefix in {
        "official", "github", "skills-sh", "clawhub", "lobehub",
        "well-known", "browse-sh", "hermes-index",
    } else None


def _execute_install(job: dict, identifier: str) -> None:
    """Always use the existing pre-install quarantine+scan+policy gate."""
    writer = _LogWriter(job)
    success = False
    try:
        # Imports also belong inside the failure boundary: dependency or
        # installer initialization failures must terminate the job with exit 1,
        # never strand the UI in an endless running=true poll.
        from rich.console import Console
        from tools.skills_hub import HubLockFile
        from aro_cli.skills_hub import do_install

        console = Console(file=writer, force_terminal=False, color_system=None, width=110)
        before = HubLockFile().list_installed()
        if any(row.get("identifier") == identifier for row in before):
            raise ValueError("This skill is already installed in the selected profile.")
        console.print("Aro: scanning and installing the selected skill without force.")
        # The installer re-fetches/re-scans the bundle and requires an allow
        # verdict independently of any prior UI preview or scan. skip_confirm
        # is safe only because this RPC is explicitly initiated by an install
        # click and MUST be permission-gated by the Desktop caller.
        do_install(
            identifier, console=console, skip_confirm=True, force=False,
            source_id=_source_pin(identifier),
        )
        # do_install is a legacy console command and returns None even when
        # the security gate blocked a write. The lockfile is authoritative.
        after = HubLockFile().list_installed()
        if not any(row.get("identifier") == identifier for row in after):
            raise RuntimeError(
                "Install was not recorded. The security gate may have refused "
                "the bundle; inspect the action log."
            )
        console.print("Aro: installation confirmed by profile lockfile.")
        success = True
    except Exception as exc:
        writer.write("Aro: install failed: " + str(exc) + "\n")
    finally:
        writer.flush()
        with _guard:
            job["running"] = False
            job["exit_code"] = 0 if success else 1
            job["finished_at"] = time.monotonic()


def _purge_expired(now: float) -> None:
    expired = [
        name for name, job in _jobs.items()
        if not job["running"] and now - (job.get("finished_at") or now) > _RETENTION_S
    ]
    for name in expired:
        _jobs.pop(name, None)
    if len(_jobs) > _MAX_HISTORY:
        completed = sorted(
            (j for j in _jobs.values() if not j["running"]),
            key=lambda j: j.get("finished_at") or j["created_at"],
        )
        for job in completed[:max(0, len(_jobs) - _MAX_HISTORY)]:
            _jobs.pop(job["name"], None)


def start_install(identifier: str) -> dict:
    """Schedule one user-requested install in the currently authorized profile."""
    if not isinstance(identifier, str):
        raise ValueError("A Skills Hub identifier is required")
    identifier = identifier.strip()
    if not identifier or len(identifier) > 2048 or "/" not in identifier:
        raise ValueError("Use a full, bounded Skills Hub identifier")
    owner = _owner()
    ctx = contextvars.copy_context()
    with _guard:
        now = time.monotonic()
        _purge_expired(now)
        pending = sum(1 for job in _jobs.values() if job["running"])
        if pending >= _MAX_PENDING:
            raise RuntimeError("The Skills Hub install queue is full")
        if any(job["running"] and job["owner"] == owner for job in _jobs.values()):
            raise RuntimeError("An install for this profile is already running")
        name = "aro-skills-install-" + secrets.token_hex(10)
        job = {
            "name": name, "owner": owner, "running": True, "exit_code": None,
            "pid": None, "lines": [], "created_at": now, "finished_at": None,
        }
        _jobs[name] = job
        try:
            _pool.submit(lambda: ctx.run(_execute_install, job, identifier))
        except Exception:
            _jobs.pop(name, None)
            raise
    return {"name": name, "ok": True, "pid": None}


def action_status(name: str, lines: int = 200) -> dict:
    """Return a bounded tracked action status, isolated by profile owner."""
    owner = _owner()
    with _guard:
        job = _jobs.get(name)
        if not job or job["owner"] != owner:
            raise LookupError("Unknown or inaccessible Aro Skills Hub action")
        limit = min(max(int(lines), 1), 2000)
        return {
            "name": name,
            "running": job["running"],
            "exit_code": job["exit_code"],
            "pid": None,
            "lines": list(job["lines"][-limit:]),
        }
