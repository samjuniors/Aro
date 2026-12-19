"""Profile-private, atomic receipts for native OLYQA Skills Hub background jobs.

Each opaque job ID maps to a bounded JSON record under its own profile home.
Receipts are diagnostic/status evidence, not authorization to use a skill.
Incomplete receipts after a worker restart become failed/interrupted; never
silently assume that an install succeeded from disk state alone.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import time
from pathlib import Path

NAME_RE = re.compile(r"\Aaro-skills-(?:install|uninstall|update)-[a-f0-9]{20}\Z")
_MAX_BYTES = 1_500_000
_MAX_LINES = 500
_MAX_DAYS = 7
_MAX_RECEIPTS = 256


def _is_redirect(path: Path) -> bool:
    return path.is_symlink() or (hasattr(path, "is_junction") and path.is_junction())


def _directory(owner: str, *, create: bool) -> Path:
    home = Path(owner)
    if not home.is_absolute():
        raise ValueError("Profile home must be absolute")
    # Resolve only the owner (the worker's validated effective profile home).
    # Never follow a crafted symlink/junction below it to a different tree.
    root = home.resolve()
    parent = root
    for segment in ("skills", ".hub", "aro-actions"):
        parent = parent / segment
        if _is_redirect(parent):
            raise RuntimeError("Refusing redirected Skills Hub receipt directory")
        if create:
            parent.mkdir(exist_ok=True)
    if create and os.name != "nt":
        os.chmod(parent, 0o700)
    return parent


def _path(owner: str, name: str, *, create: bool) -> Path:
    if not isinstance(name, str) or NAME_RE.fullmatch(name) is None:
        raise ValueError("Invalid native Skills Hub job name")
    path = _directory(owner, create=create) / (name + ".json")
    if _is_redirect(path):
        raise RuntimeError("Refusing redirected Skills Hub receipt file")
    return path


def _sanitized(job: dict) -> dict:
    return {
        "version": 1,
        "name": job["name"],
        "kind": job.get("kind", "install"),
        "identifier": str(job.get("identifier", ""))[:2048],
        "running": bool(job["running"]),
        "phase": job.get("phase", "queued"),
        "exit_code": job.get("exit_code"),
        "pid": None,
        "lines": [str(line)[:3000] for line in job.get("lines", [])[-_MAX_LINES:]],
        "created_epoch": float(job.get("created_epoch") or time.time()),
        "finished_epoch": job.get("finished_epoch"),
    }


def save(owner: str, job: dict) -> None:
    """Atomic replace + fsync so no status appears terminal before persistence."""
    payload = json.dumps(_sanitized(job), ensure_ascii=False).encode("utf-8")
    if len(payload) > _MAX_BYTES:
        raise RuntimeError("Skills Hub job receipt exceeds size limit")
    path = _path(owner, job["name"], create=True)
    tmp = path.with_name("." + path.name + "." + secrets.token_hex(8) + ".tmp")
    try:
        fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as fp:
            fp.write(payload)
            fp.flush()
            os.fsync(fp.fileno())
        os.replace(tmp, path)
        if os.name != "nt":
            os.chmod(path, 0o600)
    finally:
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass


def load(owner: str, name: str) -> dict | None:
    """Read a known job only from the current profile, never another owner."""
    path = _path(owner, name, create=False)
    if not path.exists():
        return None
    if path.stat().st_size > _MAX_BYTES:
        raise RuntimeError("Skills Hub receipt exceeds size limit")
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except (ValueError, UnicodeError, OSError) as exc:
        raise RuntimeError("Skills Hub receipt is unreadable") from exc
    if not isinstance(data, dict) or data.get("name") != name or data.get("version") != 1:
        raise RuntimeError("Skills Hub receipt is invalid")
    if (type(data.get("running")) is not bool or not isinstance(data.get("lines"), list)
            or any(not isinstance(line, str) for line in data["lines"])):
        raise RuntimeError("Skills Hub receipt has an invalid status payload")
    if not data["running"] and not isinstance(data.get("exit_code"), int):
        raise RuntimeError("Completed Skills Hub receipt lacks an exit code")
    return data


def recover_interrupted(owner: str, data: dict) -> dict:
    """An unfinished receipt without a live in-process job is NOT success."""
    if not data["running"]:
        return data
    recovered = {
        **data,
        "running": False,
        "phase": "interrupted",
        "exit_code": 1,
        "finished_epoch": time.time(),
        "lines": [
            *data["lines"],
            "OLYQA worker restarted during this action. Completion is unknown; "
            "check installed skills before retrying.",
        ][-_MAX_LINES:],
    }
    save(owner, recovered)
    return recovered


def prune(owner: str) -> None:
    """Bound on-disk growth without touching active/incomplete receipts."""
    root = _directory(owner, create=False)
    if not root.is_dir():
        return
    candidates = []
    for item in root.glob("aro-skills-*.json"):
        if not NAME_RE.fullmatch(item.stem) or _is_redirect(item):
            continue
        try:
            data = load(owner, item.stem)
            if data is not None and not data["running"]:
                candidates.append((item.stat().st_mtime, item))
        except (OSError, ValueError, RuntimeError):
            continue
    candidates.sort()
    now = time.time()
    for index, (mtime, item) in enumerate(candidates):
        if mtime < now - _MAX_DAYS * 86400 or index < max(0, len(candidates) - _MAX_RECEIPTS):
            item.unlink(missing_ok=True)
