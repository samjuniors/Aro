"""OLYQA-owned, conservative Skills Hub update/uninstall operations.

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
import itertools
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
    """OS-exclusive, fail-closed lock shared by all OLYQA stdio worker processes.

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
            stream.write("OLYQA native skill mutation; PID " + str(os.getpid()) + "\n")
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
    entries = file_count = total_bytes = 0
    for child in itertools.chain((path,), path.rglob("*")):
        entries += 1
        if entries > _MAX_BACKUP_FILES * 2:
            raise ValueError("Skill contains too many filesystem entries")
        if _is_path_redirect(child):
            raise ValueError("Skill contains symlink/junction; refusing mutation")
        if child.is_file():
            file_count += 1
            total_bytes += child.stat().st_size
            if file_count > _MAX_BACKUP_FILES or total_bytes > _MAX_BACKUP_BYTES:
                raise ValueError("Skill exceeds safe inspection and backup limits")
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


def _backup_dir(owner: str, *, create: bool = False) -> Path:
    base = receipts._directory(owner, create=create).parent / "aro-backups"
    if receipts._is_redirect(base):
        raise ValueError("Refusing redirected skill backups directory")
    if create:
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
        backup = _backup_dir(owner, create=False) / (secrets.token_hex(12) + "-" + name)
        if backup.exists() or receipts._is_redirect(backup):
            raise RuntimeError("Skill backup collision")
        writer.write("OLYQA: verified unchanged skill, original-source identity and safe path.\n")

        if plan["kind"] == "uninstall":
            # Rename rather than erase: the user's original files are retained
            # in the same profile on the same filesystem for manual recovery.
            _backup_dir(owner, create=True)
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
            from aro_cli.skills_hub import _clear_skills_cache
            _clear_skills_cache()
            writer.write("OLYQA: uninstalled. Backup retained in profile .hub/aro-backups.\n")
            return

        # Never use the legacy do_update() here: it internally calls
        # do_install(force=True), which can override security policy. Fetch
        # through only the lockfile's original source and scan with force=False.
        from tempfile import TemporaryDirectory
        from aro_cli.skills_hub import _resolve_source_meta_and_bundle
        from tools.skills_hub import _quarantine_dir, ensure_hub_dirs, skills_hub_http_session
        from tools.skills_hub_install import (
            _source_matches, bundle_content_hash, install_from_quarantine
        )
        from tools.skills_hub_models import _validate_bundle_rel_path
        from tools.skills_hub_search import create_source_router
        from tools.skills_guard import scan_skill, should_allow_install

        sources = [
            source for source in create_source_router()
            if _source_matches(source, entry.get("source", ""))
        ]
        if not sources:
            raise ValueError("The installed skill's original source is not available")
        with skills_hub_http_session():
            meta, bundle, matched = _resolve_source_meta_and_bundle(
                entry["identifier"], sources
            )
        if bundle is None or matched not in sources:
            raise RuntimeError("No skill bundle returned from the original source")
        expected_source = entry.get("source", "").replace("skills.sh", "skills-sh")
        actual_source = str(bundle.source).replace("skills.sh", "skills-sh")
        if (bundle.identifier != entry["identifier"] or bundle.name != name
                or actual_source != expected_source
                or not _source_matches(matched, entry.get("source", ""))):
            raise ValueError("Fetched skill identity differs from installed provenance")
        if len(bundle.files) > _MAX_BACKUP_FILES:
            raise ValueError("Update bundle has too many files")
        total_bytes = 0
        validated = []
        seen_paths = set()
        for rel, content in bundle.files.items():
            safe_rel = _validate_bundle_rel_path(rel)
            if safe_rel in seen_paths:
                raise ValueError("Update bundle has duplicate normalized file paths")
            seen_paths.add(safe_rel)
            if not isinstance(content, (bytes, str)):
                raise ValueError("Unsupported update bundle file")
            data = content.encode("utf-8") if isinstance(content, str) else content
            total_bytes += len(data)
            if total_bytes > _MAX_BACKUP_BYTES:
                raise ValueError("Update bundle exceeds maximum safe size")
            validated.append((safe_rel, data))
        if not any(rel == "SKILL.md" for rel, _ in validated):
            raise ValueError("Updated skill has no SKILL.md")
        latest_hash = bundle_content_hash(bundle)
        if latest_hash == actual_hash:
            writer.write("OLYQA: already up to date; no files changed.\n")
            return

        ensure_hub_dirs()
        with TemporaryDirectory(prefix="aro-update-", dir=str(_quarantine_dir())) as tmp:
            quarantine = Path(tmp) / name
            quarantine.mkdir()
            for rel, data in validated:
                destination = quarantine.joinpath(*rel.split("/"))
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(data)
            scan_source = "official" if bundle.source == "official" else bundle.identifier
            scan = scan_skill(quarantine, source=scan_source)
            allowed, reason = should_allow_install(scan, force=False)
            if allowed is not True:
                raise ValueError("Updated skill rejected by security policy: " + reason)
            # A trusted, policy-allowed, fully staged bundle is ready. Retain
            # original copy before invoking legacy installer path (which can
            # delete the installed directory internally).
            _backup_dir(owner, create=True)
            shutil.copytree(target, backup, symlinks=False)
            writer.write("OLYQA: original backed up; installing scanned update.\n")
            category = str(Path(entry["install_path"]).parent)
            if category == ".":
                category = ""
            try:
                install_from_quarantine(quarantine, name, category, bundle, scan)
                latest = HubLockFile().get_installed(name)
                if (not latest or latest.get("identifier") != entry["identifier"]
                        or str(latest.get("source", "")).replace("skills.sh", "skills-sh") != expected_source):
                    raise RuntimeError("Update changed source identity or lost lockfile entry")
                updated_path = _resolve_lock_install_path(latest.get("install_path", ""), name)
                if updated_path != target or not updated_path.is_dir():
                    raise RuntimeError("Update moved or removed the installed skill")
                installed_hash = content_hash(updated_path)
                if latest.get("content_hash") != installed_hash:
                    raise RuntimeError("Updated lockfile does not match installed bytes")
            except Exception:
                # Never delete a failed new version. Move it aside, then
                # restore the saved original directory and prior lock state.
                # If recovery itself fails, preserve the backup for manual repair.
                if target.exists():
                    failed = _backup_dir(owner, create=True) / (secrets.token_hex(12) + "-failed-" + name)
                    os.replace(target, failed)
                os.replace(backup, target)
                _restore_lock_entry(name, entry)
                raise
        from aro_cli.skills_hub import _clear_skills_cache
        _clear_skills_cache()
        writer.write("OLYQA: scanned update verified; original backup retained.\n")
