"""Aro-owned, conservative Skills Hub update/uninstall operations.

Two explicit steps: (1) preflight installed skill and issue short-lived,
profile-bound one-shot plan; (2) confirmation consumes plan and a background
job revalidates it under a per-profile exclusive filesystem mutation lock.

No arbitrary paths/commands, no force flags, no deletions of user-modified
skills. A recoverable copy of removed/replaced files is kept in the profile's
private .hub/aro-backups directory. Backups are never pruned automatically.
"""
from __future__ import annotations

import contextlib
import hashlib
import json
import os
import secrets
import shutil
import threading
import time
from pathlib import Path
from typing import Any

from tools import aro_skill_job_receipts as receipts

_PLAN_TTL_S = 300
_MAX_PLANS = 32
_MAX_BACKUP_BYTES = 100 * 1024 * 1024
_MAX_BACKUP_FILES = 2048
_guard = threading.RLock()
_plans: dict[str, dict[str, Any]] = {}


def _home() -> str:
    from hermes_constants import get_hermes_home
    return str(Path(get_hermes_home()).resolve())


@contextlib.contextmanager
def mutation_lock(owner: str):
    """OS-exclusive, fail-closed lock shared by all Aro stdio worker processes.

    Deliberately do not steal stale locks after a crash: a duplicate installer
    may still be alive. A user must inspect/reconcile before manual recovery.
    """
    root = receipts._directory(owner, create=True)
    path = root / "profile-mutation.lock"
    if receipts._is_redirect(path):
        raise RuntimeError("Refusing redirected profile mutation lock")
    try:
        fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError as exc:
        raise RuntimeError(
            "A Skills Hub mutation lock exists for this profile. "
            "Another operation may be active or interrupted; inspect recovery receipts."
        ) from exc
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            stream.write("Aro native skill mutation; PID " + str(os.getpid()) + "\n")
            stream.flush()
            os.fsync(stream.fileno())
        yield
    finally:
        # Safe only while still owner of this lock. Another process cannot
        # acquire the same path while it exists; never automatically steal it.
        path.unlink(missing_ok=True)


def _row(name: str) -> tuple[dict, Path, str]:
    from tools.skills_hub import HubLockFile
    from tools.skills_hub_install import _is_path_redirect, _resolve_lock_install_path
    from tools.skills_guard import content_hash
    from tools.skills_hub_models import _validate_skill_name

    if not isinstance(name, str) or not name or len(name) > 128:
        raise ValueError("A valid installed skill name is required")
    name = _validate_skill_name(name)
    entry = HubLockFile().get_installed(name)
    if not isinstance(entry, dict) or not entry.get("identifier"):
        raise ValueError("Only installed Skills Hub entries can be modified")
    expected_hash = entry.get("content_hash")
    if not isinstance(expected_hash, str) or not expected_hash.startswith("sha256:"):
        raise ValueError("Missing install-time hash; refusing destructive mutation")
    path = _resolve_lock_install_path(entry.get("install_path", ""), name)
    if not path.is_dir() or not (path / "SKILL.md").is_file():
        raise ValueError("Installed skill folder is missing or incomplete")
    for child in (path, *path.rglob("*")):
        if _is_path_redirect(child):
            raise ValueError("Skill contains symlink/junction; refusing mutation")
    actual_hash = content_hash(path)
    if expected_hash != actual_hash:
        raise ValueError("Skill has local changes; refusing update or removal")
    return dict(entry), path, actual_hash


def _signature(name: str, entry: dict, current_hash: str) -> str:
    stable = {
        "name": name, "identifier": entry["identifier"],
        "source": entry.get("source", ""), "install_path": entry.get("install_path", ""),
        "content_hash": entry.get("content_hash", ""), "current_hash": current_hash,
    }
    return hashlib.sha256(json.dumps(stable, sort_keys=True).encode("utf-8")).hexdigest()


def prepare(kind: str, name: str) -> dict:
    """A read-only, expiring confirmation plan for a single installed Hub skill."""
    if kind not in ("uninstall", "update"):
        raise ValueError("Unknown Skills Hub operation")
    entry, path, current_hash = _row(name)
    owner = _home()
    token = secrets.token_urlsafe(28)
    now = time.time()
    summary = {
        "token": token, "kind": kind, "name": name,
        "identifier": entry["identifier"], "source": entry.get("source", ""),
        "install_path": entry["install_path"], "current_hash": current_hash,
        "local_edits": False, "backup_retained": True, "requires_confirmation": True,
        "expires_at": now + _PLAN_TTL_S,
    }
    plan = {
        **summary, "owner": owner,
        "signature": _signature(name, entry, current_hash),
    }
    with _guard:
        for key, stored in list(_plans.items()):
            if stored["expires_at"] < now:
                _plans.pop(key, None)
        if len(_plans) >= _MAX_PLANS:
            raise RuntimeError("Too many unconfirmed Skills Hub changes")
        _plans[token] = plan
    return summary


def consume(token: str, confirmed: bool) -> dict:
    """One-time plan; re-check under exclusive lock in the background job."""
    if confirmed is not True or not isinstance(token, str) or not token:
        raise ValueError("Explicit confirmation and a valid plan token are required")
    owner = _home()
    with _guard:
        plan = _plans.pop(token, None)
    if not plan or plan["owner"] != owner or plan["expires_at"] < time.time():
        raise ValueError("Skills Hub change plan expired or belongs to another profile")
    return plan


def _backup_dir(owner: str) -> Path:
    base = receipts._directory(owner, create=True).parent / "aro-backups"
    if receipts._is_redirect(base):
        raise ValueError("Refusing redirected skill backups directory")
    base.mkdir(exist_ok=True)
    if os.name != "nt":
        os.chmod(base, 0o700)
    return base


def _check_backup_budget(path: Path) -> None:
    count = total = 0
    for item in path.rglob("*"):
        if not item.is_file():
            continue
        count += 1
        total += item.stat().st_size
        if count > _MAX_BACKUP_FILES or total > _MAX_BACKUP_BYTES:
            raise ValueError("Skill exceeds safe backup size/count limit")


def _restore_lock_entry(name: str, entry: dict) -> None:
    from tools.skills_hub import HubLockFile
    lock = HubLockFile()
    data = lock.load()
    data["installed"][name] = entry
    lock.save(data)


def execute(plan: dict, writer) -> None:
    """Execute a confirmed plan after checking unchanged state and lock ownership."""
    from tools.skills_hub import HubLockFile, append_audit_log
    from tools.skills_guard import content_hash
    from tools.skills_hub_install import _resolve_lock_install_path

    owner = _home()
    if plan["owner"] != owner or plan["kind"] not in ("uninstall", "update"):
        raise ValueError("Profile or operation mismatch")
    name = plan["name"]
    with mutation_lock(owner):
        entry, target, actual_hash = _row(name)
        if _signature(name, entry, actual_hash) != plan["signature"]:
            raise ValueError("Skill changed after confirmation; review again")
        _check_backup_budget(target)
        backup = _backup_dir(owner) / (secrets.token_hex(12) + "-" + name)
        if backup.exists() or receipts._is_redirect(backup):
            raise RuntimeError("Skill backup collision")
        writer.write("Aro: verified unchanged skill, original-source identity and safe path.\n")

        if plan["kind"] == "uninstall":
            # Rename rather than erase: the user's original files are retained
            # in the same profile on the same filesystem for manual recovery.
            os.replace(target, backup)
            try:
                HubLockFile().record_uninstall(name)
            except Exception:
                os.replace(backup, target)
                raise
            append_audit_log(
                "UNINSTALL", name, entry.get("source", "hub"),
                entry.get("trust_level", "community"), "n/a", "aro_archived"
            )
            writer.write("Aro: uninstalled. Backup retained in profile .hub/aro-backups.\n")
            return

        # For update, the legacy do_update handles original-source pinning,
        # scanner policy and local-edit refusal (force=False). We add a full
        # backup and validate installed bytes/lockfile after its return.
        shutil.copytree(target, backup, symlinks=False)
        writer.write("Aro: recovery backup saved; checking original-source updates.\n")
        from rich.console import Console
        from aro_cli.skills_hub import do_update
        console = Console(file=writer, force_terminal=False, color_system=None, width=110)
        try:
            do_update(name=name, console=console, force=False)
            latest = HubLockFile().get_installed(name)
            if not latest or latest.get("identifier") != entry["identifier"]:
                raise RuntimeError("Update changed source identity or lost lockfile entry")
            updated_path = _resolve_lock_install_path(latest.get("install_path", ""), name)
            if updated_path != target or not updated_path.is_dir():
                raise RuntimeError("Update moved or removed the installed skill")
            new_hash = content_hash(updated_path)
            if latest.get("content_hash") != new_hash:
                raise RuntimeError("Update did not record the installed bytes accurately")
        except Exception:
            # Keep any failed new copy for investigation, restore the old copy
            # from backup and the original lock state. If restoration fails,
            # leave the backup and a failed receipt for manual recovery.
            if target.exists():
                failed = _backup_dir(owner) / (secrets.token_hex(12) + "-failed-" + name)
                os.replace(target, failed)
            os.replace(backup, target)
            _restore_lock_entry(name, entry)
            raise
        writer.write("Aro: update verified. Previous version backup retained.\n")
