"""aro_migration.py — one-time, non-destructive copy of user data from ~/.aro to ~/.olyqa.

OLYQA 1.0.0 keeps its data in ``~/.olyqa`` (``%LOCALAPPDATA%\\olyqa`` on Windows). Builds before
that used ``~/.aro``. The installers call this module (stdlib only: it runs on the bootstrap
Python before any dependency is installed) so a reinstall keeps the user's config, keys,
sessions, memories, skills and profiles:

- Only user data is copied. The code checkout (``hermes-agent/``), published launchers (``bin/``),
  runtimes, caches, virtualenvs and live-process files are left behind; the installer rebuilds them.
- Nothing in the target is overwritten, and the source is never moved, changed or deleted.
- SQLite databases are copied with the sqlite backup API, so a live writer can't tear the copy.
- A marker file makes it run once; ~/.hermes (a separate Hermes Agent install) is never read.

Run as a script: ``python -I aro_migration.py [TARGET_HOME]``. It migrates only when TARGET_HOME
is the platform default home, and prints a one-line JSON result.
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import sys
import time
from pathlib import Path
from typing import Any

MIGRATION_MARKER_FILE = ".aro_migrated"

# Regenerable or install-owned trees at a home root (or a profiles/<name>/ root).
_SKIP_ROOT_DIRS = frozenset({
    "hermes-agent", "bin", "tools", "installs", "models", "runtimes", "node", "cache",
    "image_cache", "audio_cache", "logs", "backups", "state-snapshots", "checkpoints",
    "browser-profiles", "browser-profile", "browser_profiles", "desktop-ssh",
})
# Regenerable trees at any depth.
_SKIP_ANY_DIRS = frozenset({
    "__pycache__", ".git", "node_modules", ".venv", "venv", "site-packages", ".cache",
})
# Live-process and install-stamp files that describe the old location.
_SKIP_NAMES = frozenset({
    MIGRATION_MARKER_FILE, ".backup.lock", "gateway.pid", "cron.pid", "gateway.lock",
    "gateway_state.json", "processes.json", ".install_method", "desktop-build-stamp.json",
})
_SKIP_SUFFIXES = (".pyc", ".pyo", ".db-wal", ".db-shm", ".db-journal")


def _home_for(name: str) -> Path:
    suffix = os.environ.get("ARO_DATA_DIR_SUFFIX") or os.environ.get("HERMES_DATA_DIR_SUFFIX", "")
    if sys.platform == "win32":
        local_appdata = os.environ.get("LOCALAPPDATA", "").strip()
        base = Path(local_appdata) if local_appdata else Path.home() / "AppData" / "Local"
        return base / (name + suffix)
    return Path.home() / ("." + name + suffix)


def default_home() -> Path:
    """The platform default OLYQA home (mirrors ``aro_constants._get_platform_default_hermes_home``)."""
    return _home_for("olyqa")


def legacy_home() -> Path:
    """Where builds before 1.0.0 kept their data (``~/.aro``, ``%LOCALAPPDATA%\\aro``)."""
    return _home_for("aro")


def _skip_dir(rel_dir: Path, name: str) -> bool:
    if name in _SKIP_ANY_DIRS:
        return True
    parts = rel_dir.parts
    at_root = not parts or (len(parts) == 2 and parts[0] == "profiles")
    return at_root and name in _SKIP_ROOT_DIRS


def _copy_file(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix == ".db":
        try:
            source = sqlite3.connect(f"{src.as_uri()}?mode=ro", uri=True, timeout=10)
            try:
                target = sqlite3.connect(dst)
                try:
                    source.backup(target)
                finally:
                    target.close()
            finally:
                source.close()
            return
        except sqlite3.Error:
            dst.unlink(missing_ok=True)  # not a database after all: fall back to a plain copy
    shutil.copy2(src, dst)


def migrate_home(source_home: Path | str | None = None,
                 target_home: Path | str | None = None) -> dict[str, Any]:
    """Copy user data from *source_home* (default ``legacy_home()``) into *target_home* (default
    ``default_home()``) once.

    Returns ``{"status", "source", "target", "copied", "error"}``; ``status`` is ``success``,
    ``already_migrated``, ``no_source`` or ``permission_denied``. ``copied`` lists the top-level
    entries that received at least one file.
    """
    src = Path(source_home) if source_home is not None else legacy_home()
    tgt = Path(target_home) if target_home is not None else default_home()
    result: dict[str, Any] = {"status": "success", "source": str(src), "target": str(tgt),
                              "copied": [], "error": None}

    marker = tgt / MIGRATION_MARKER_FILE
    if marker.exists():
        result["status"] = "already_migrated"
        return result
    if not src.is_dir():
        result["status"] = "no_source"
        return result
    try:
        if src.resolve() == tgt.resolve():
            result["status"] = "no_source"
            return result
    except OSError:
        pass
    try:
        tgt.mkdir(parents=True, exist_ok=True)
    except OSError as e:
        result["status"] = "permission_denied"
        result["error"] = f"Cannot create target directory {tgt}: {e}"
        return result

    copied: list[str] = []
    failed: list[str] = []
    for dirpath, dirnames, filenames in os.walk(src, followlinks=False):
        here = Path(dirpath)
        rel_dir = here.relative_to(src)
        dirnames[:] = sorted(d for d in dirnames
                             if not _skip_dir(rel_dir, d) and not (here / d).is_symlink())
        for name in sorted(filenames):
            if name in _SKIP_NAMES or name.endswith(_SKIP_SUFFIXES):
                continue
            file_src = here / name
            rel = rel_dir / name
            file_dst = tgt / rel
            if file_src.is_symlink() or not file_src.is_file() or file_dst.exists():
                continue  # never overwrite: a file already in the target is the user's newer copy
            try:
                _copy_file(file_src, file_dst)
            except OSError:
                failed.append(str(rel))
                continue
            if rel.parts[0] not in copied:
                copied.append(rel.parts[0])
    result["copied"] = copied
    if failed:
        result["error"] = f"Could not copy {len(failed)} file(s), first: {failed[0]}"

    try:
        marker.write_text(json.dumps({"source": str(src), "migrated_at": time.time(),
                                      "migrated_items": copied, "failed": failed}, indent=2),
                          encoding="utf-8")
    except OSError as e:
        result["error"] = f"Warning: could not write marker file: {e}"
    return result


def main(argv: list[str]) -> int:
    target = Path(argv[1]).expanduser() if len(argv) > 1 and argv[1].strip() else default_home()
    try:
        is_default = target.resolve() == default_home().resolve()
    except OSError:
        is_default = False
    # A custom HERMES_HOME is the user's own choice of folder: don't fill it from ~/.aro.
    result = migrate_home(target_home=target) if is_default else {
        "status": "skipped_custom_home", "source": str(legacy_home()), "target": str(target),
        "copied": [], "error": None}
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
