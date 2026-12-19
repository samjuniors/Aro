"""Profile-owned, receipt-backed Skills Hub jobs for OLYQA direct stdio.

The installer is not interruptible once started: stopping a thread during
quarantine/scan/filesystem writes could corrupt skills. Cancellation is
accepted only while a job remains queued, using Future.cancel(). No fake
success is returned on missing jobs or worker crashes. No arbitrary commands.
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
from tools import aro_skill_job_receipts as receipts

_MAX_PENDING = 6
_MAX_HISTORY = 80
_MAX_LINES = 200
_RETENTION_S = 30 * 60

_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="aro-skills-install")
atexit.register(lambda: _pool.shutdown(wait=False, cancel_futures=True))
_guard = threading.RLock()
_jobs: dict[str, dict[str, Any]] = {}
_futures: dict[str, Any] = {}


def _owner() -> str:
    """Effective profile home, captured before the RPC scope is released."""
    return str(Path(get_hermes_home()).resolve())


def _persist(job: dict) -> None:
    receipts.save(job["owner"], job)


class _LogWriter:
    """Bounded, profile-private streaming logs saved with the receipt."""

    def __init__(self, job: dict):
        self.job = job
        self.pending = ""
        self.encoding = "utf-8"

    def write(self, value: str) -> int:
        text = value if isinstance(value, str) else str(value)
        with _guard:
            whole = self.pending + text
            parts = whole.split("\n")
            self.pending = parts.pop()[-2000:]
            self.job["lines"].extend(line[:2000] for line in parts)
            self.job["lines"] = self.job["lines"][-_MAX_LINES:]
            if parts:
                _persist(self.job)
        return len(text)

    def flush(self) -> None:
        with _guard:
            if self.pending:
                self.job["lines"].append(self.pending[:2000])
                self.job["lines"] = self.job["lines"][-_MAX_LINES:]
                self.pending = ""
                _persist(self.job)

    def isatty(self) -> bool:
        return False


def _source_pin(identifier: str) -> str | None:
    prefix = identifier.split("/", 1)[0]
    return prefix if prefix in {
        "official", "github", "skills-sh", "clawhub", "lobehub",
        "well-known", "browse-sh", "hermes-index",
    } else None


def _execute_install(job: dict, identifier: str) -> None:
    """Run original installer with independent pre-write scan and real receipt."""
    writer = _LogWriter(job)
    success = False
    try:
        with _guard:
            if job["phase"] == "canceled":
                return
            job["phase"] = "running"
            _persist(job)
        from rich.console import Console
        from tools.skills_hub import HubLockFile
        from aro_cli.skills_hub import do_install

        from tools.aro_desktop_skill_mutations import mutation_lock
        with mutation_lock(job["owner"]):
            console = Console(file=writer, force_terminal=False, color_system=None, width=110)
            before = HubLockFile().list_installed()
            if any(entry.get("identifier") == identifier for entry in before):
                raise ValueError("This skill is already installed in the selected profile.")
            console.print("OLYQA: scanning and installing the selected skill without force.")
            # A UI scan cannot authorize different upstream bytes: the installer
            # always re-fetches and re-scans independently before any writes.
            do_install(identifier, console=console, skip_confirm=True,
                       force=False, source_id=_source_pin(identifier))
            after = HubLockFile().list_installed()
            if not any(entry.get("identifier") == identifier for entry in after):
                raise RuntimeError(
                    "Install was not recorded. The security gate may have refused "
                    "the bundle; inspect the action log."
                )
            console.print("OLYQA: installation confirmed by profile lockfile.")
            success = True
    except Exception as exc:
        try:
            writer.write("OLYQA: install failed: " + str(exc) + "\n")
        except Exception:
            # A full/corrupt/private receipt directory can also fail; never
            # suppress the terminal job failure because of logging trouble.
            success = False
    finally:
        with _guard:
            try:
                writer.flush()
            except Exception:
                success = False
            job["running"] = False
            job["phase"] = "done"
            job["exit_code"] = 0 if success else 1
            job["finished_at"] = time.monotonic()
            job["finished_epoch"] = time.time()
            try:
                _persist(job)
            except Exception:
                job["exit_code"] = 1
                job["lines"].append("OLYQA: could not save the final job receipt.")
                job["lines"] = job["lines"][-_MAX_LINES:]



def _execute_mutation(job: dict, plan: dict) -> None:
    """Apply a confirmed destructive operation, preserving backup evidence."""
    writer = _LogWriter(job)
    success = False
    try:
        with _guard:
            if job["phase"] == "canceled":
                return
            job["phase"] = "running"
            _persist(job)
        from tools.aro_desktop_skill_mutations import execute
        execute(plan, writer)
        success = True
    except Exception as exc:
        try:
            writer.write("OLYQA: change failed: " + str(exc) + "\n")
        except Exception:
            success = False
    finally:
        with _guard:
            try:
                writer.flush()
            except Exception:
                success = False
            job["running"] = False
            job["phase"] = "done"
            job["exit_code"] = 0 if success else 1
            job["finished_at"] = time.monotonic()
            job["finished_epoch"] = time.time()
            try:
                _persist(job)
            except Exception:
                job["exit_code"] = 1
                job["lines"].append("OLYQA: could not save the final change receipt.")
                job["lines"] = job["lines"][-_MAX_LINES:]


def start_confirmed_mutation(token: str, confirmed: bool) -> dict:
    """Start a short-lived, profile-bound update/uninstall confirmation plan."""
    from tools.aro_desktop_skill_mutations import consume
    plan = consume(token, confirmed)
    owner = _owner()
    ctx = contextvars.copy_context()
    kind = plan["kind"]
    if kind not in ("update", "uninstall"):
        raise ValueError("Unknown Skills Hub operation")
    with _guard:
        now = time.monotonic()
        _purge_expired(now)
        receipts.prune(owner)
        if sum(1 for job in _jobs.values() if job["running"]) >= _MAX_PENDING:
            raise RuntimeError("Skills Hub mutation queue is full")
        if any(job["running"] and job["owner"] == owner for job in _jobs.values()):
            raise RuntimeError("A Skills Hub operation for this profile is already active")
        name = "aro-skills-" + kind + "-" + secrets.token_hex(10)
        job = {
            "name": name, "kind": kind, "identifier": plan["identifier"],
            "owner": owner, "running": True, "phase": "queued",
            "exit_code": None, "pid": None, "lines": [],
            "created_at": now, "created_epoch": time.time(),
            "finished_at": None, "finished_epoch": None,
        }
        _persist(job)
        _jobs[name] = job
        try:
            _futures[name] = _pool.submit(lambda: ctx.run(_execute_mutation, job, plan))
        except Exception:
            job["running"] = False
            job["exit_code"] = 1
            job["phase"] = "done"
            job["finished_epoch"] = time.time()
            job["lines"].append("OLYQA: failed to queue requested change.")
            _persist(job)
            raise
    return {"ok": True, "name": name, "pid": None}

def _purge_expired(now: float) -> None:
    expired = [
        name for name, job in _jobs.items()
        if not job["running"] and now - (job.get("finished_at") or now) > _RETENTION_S
    ]
    for name in expired:
        _jobs.pop(name, None)
        _futures.pop(name, None)
    if len(_jobs) > _MAX_HISTORY:
        completed = sorted(
            (job for job in _jobs.values() if not job["running"]),
            key=lambda job: job.get("finished_at") or job["created_at"],
        )
        for job in completed[:max(0, len(_jobs) - _MAX_HISTORY)]:
            _jobs.pop(job["name"], None)
            _futures.pop(job["name"], None)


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
        receipts.prune(owner)
        pending = sum(1 for job in _jobs.values() if job["running"])
        if pending >= _MAX_PENDING:
            raise RuntimeError("The Skills Hub install queue is full")
        if any(job["running"] and job["owner"] == owner for job in _jobs.values()):
            raise RuntimeError("An install for this profile is already running")
        name = "aro-skills-install-" + secrets.token_hex(10)
        job = {
            "name": name, "kind": "install", "identifier": identifier,
            "owner": owner, "running": True, "phase": "queued",
            "exit_code": None, "pid": None, "lines": [],
            "created_at": now, "created_epoch": time.time(),
            "finished_at": None, "finished_epoch": None,
        }
        _persist(job)  # Fail before queueing if receipts are unwritable.
        _jobs[name] = job
        try:
            _futures[name] = _pool.submit(
                lambda: ctx.run(_execute_install, job, identifier)
            )
        except Exception:
            job["running"] = False
            job["exit_code"] = 1
            job["phase"] = "done"
            job["finished_epoch"] = time.time()
            job["lines"].append("OLYQA: could not queue the job.")
            _persist(job)
            raise
    return {"name": name, "ok": True, "pid": None}


def action_status(name: str, lines: int = 200) -> dict:
    """Look up only the current profile's job; recover interrupted receipts."""
    owner = _owner()
    with _guard:
        job = _jobs.get(name)
        if job is not None and job["owner"] != owner:
            raise LookupError("Unknown or inaccessible OLYQA Skills Hub action")
        if job is None:
            try:
                data = receipts.load(owner, name)
            except ValueError:
                raise LookupError("Unknown or inaccessible OLYQA Skills Hub action")
            if data is None:
                raise LookupError("Unknown or inaccessible OLYQA Skills Hub action")
            job = receipts.recover_interrupted(owner, data)
        limit = min(max(int(lines), 1), 2000)
        return {
            "name": name,
            "running": job["running"],
            "exit_code": job["exit_code"],
            "pid": None,
            "lines": list(job["lines"][-limit:]),
        }


def cancel_queued(name: str) -> dict:
    """Cancel a queued job only. A running install cannot be stopped safely."""
    owner = _owner()
    with _guard:
        job = _jobs.get(name)
        if job is None or job["owner"] != owner:
            # A recovered record may be completed/interrupted. It cannot
            # authorize canceling a new worker's unrelated operation.
            raise LookupError("Unknown or inaccessible OLYQA Skills Hub action")
        if not job["running"]:
            return {"ok": False, "canceled": False, "reason": "Job already finished"}
        if job["phase"] != "queued":
            return {
                "ok": False, "canceled": False,
                "reason": "Job already running; unsafe to interrupt filesystem writes",
            }
        future = _futures.get(name)
        if future is None or not future.cancel():
            return {
                "ok": False, "canceled": False,
                "reason": "Job has started; cancellation is no longer safe",
            }
        job["running"] = False
        job["phase"] = "canceled"
        job["exit_code"] = 130
        job["finished_at"] = time.monotonic()
        job["finished_epoch"] = time.time()
        job["lines"].append("OLYQA: canceled before the installer started.")
        _persist(job)
        return {"ok": True, "canceled": True, "name": name}
