"""Reuse a compatible tool the machine already has instead of downloading PM's pin.

Only tools whose host build is a drop-in qualify: same command line, a version
floor, and the features OLYQA calls probed up front. Everything else stays
pinned on purpose: python and uv (uv.lock and the venv need the exact
interpreter), node/npm (native modules built against one node ABI break when
the user upgrades their system node), chromium (revision-locked to
agent-browser) and the rest (no host equivalent).

A host tool is recorded as a ``host`` fact with no store ``entry``, so no store
cleanup, repair or digest path can ever touch the user's own files. It is used
only for a package PM has not installed yet: an existing pinned install keeps
its pinned updates. When the host tool later disappears or stops qualifying,
the next install or update downloads the pin as before.

Set ``OLYQA_BUNDLED_TOOLS=1`` to always download the pinned tools. CI and
sealed bundles never reuse host tools: they build payloads other machines run.

Stdlib-only apart from PM's own modules: installers run this before any
application dependency exists.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional

_TRUTHY = ("1", "true", "yes", "on")
OPT_OUT_ENV = "OLYQA_BUNDLED_TOOLS"


@dataclass(frozen=True)
class HostTool:
    binary: Path
    version: str
    env: dict


def disabled() -> bool:
    for name in (OPT_OUT_ENV, "HERMES_BUNDLED_TOOLS", "CI"):
        if os.environ.get(name, "").strip().lower() in _TRUTHY:
            return True
    return False


def _run(binary: Path, *args: str) -> str:
    try:
        proc = subprocess.run([str(binary), *args], capture_output=True, timeout=20,
                              stdin=subprocess.DEVNULL)
    except (OSError, subprocess.TimeoutExpired):
        return ""
    if proc.returncode != 0:
        return ""
    return (proc.stdout or b"").decode("utf-8", "replace") + (proc.stderr or b"").decode("utf-8", "replace")


def _version(text: str, pattern: str) -> Optional[tuple[int, int, str]]:
    match = re.search(pattern, text)
    if not match:
        return None
    return int(match.group(1)), int(match.group(2)), match.group(0).split()[-1]


def _excluded_roots() -> list[Path]:
    """Never adopt PM's own store or this checkout as a "host" tool: activate()
    puts store dirs first on PATH, and a host fact pointing into the store
    would dangle the moment the store prunes that entry."""
    roots = []
    try:
        from pm import paths

        roots += [paths.store_root(), paths.writable_store_root(), paths.repo_root()]
    except Exception:
        pass
    return [r.resolve() for r in roots]


def _which(name: str) -> Optional[Path]:
    hit = shutil.which(name)
    if not hit:
        return None
    path = Path(hit).absolute()
    real = path.resolve()
    # Windows' which() checks the current directory first; a tool sitting in
    # whatever folder the installer runs from is not "installed on the machine".
    if path.parent == Path.cwd().absolute() and str(Path.cwd()) not in os.environ.get("PATH", "").split(os.pathsep):
        return None
    if any(p.is_relative_to(root) for root in _excluded_roots() for p in (path, real)):
        return None
    # Keep the PATH name, not the resolved target: a package manager's link
    # (Homebrew's bin/ffmpeg) survives upgrades, the versioned target does not.
    return path if real.is_file() else None


def _floor_ok(found: Optional[tuple[int, int, str]], floor: tuple[int, int]) -> bool:
    return found is not None and (found[0], found[1]) >= floor


# --- per-tool rules ---------------------------------------------------------

FFMPEG_FLOOR = (6, 0)
# What OLYQA's own ffmpeg calls use (voice: opus/aac/wav/ogg/raw pcm/.m4a via
# the ipod muxer; screen capture: the platform grab device). A host build
# missing any of them would fail later at the point of use, so it does not qualify.
FFMPEG_ENCODERS = ("libopus", "aac")
FFMPEG_MUXERS = ("ogg", "wav", "s16le", "ipod", "mp4")
FFMPEG_DEVICES = {"linux": ("x11grab",), "darwin": ("avfoundation", "audiotoolbox"), "win32": ("gdigrab",)}


# Dirs every launch already has on PATH; prepending one would reorder the user's PATH.
_SYSTEM_BIN_DIRS = {"/bin", "/usr/bin", "/usr/local/bin", "/sbin", "/usr/sbin"}


def _path_env(binary: Path) -> dict:
    """PATH entry for a reused tool, so ``shutil.which`` finds it even when OLYQA
    starts with a reduced PATH (desktop or service launch)."""
    bindir = str(binary.parent)
    return {} if bindir in _SYSTEM_BIN_DIRS else {"PATH": [bindir]}


def _listed(text: str, name: str) -> bool:
    return re.search(rf"^\s*[A-Z.]+\s+{re.escape(name)}\s", text, re.MULTILINE) is not None


def _ffmpeg(target: str) -> Optional[HostTool]:
    binary = _which("ffmpeg")
    if binary is None:
        return None
    found = _version(_run(binary, "-hide_banner", "-version"), r"ffmpeg version n?(\d+)\.(\d+)\S*")
    if not _floor_ok(found, FFMPEG_FLOOR):
        return None
    encoders = _run(binary, "-hide_banner", "-encoders")
    muxers = _run(binary, "-hide_banner", "-muxers")
    if not all(_listed(encoders, e) for e in FFMPEG_ENCODERS):
        return None
    if not all(_listed(muxers, m) for m in FFMPEG_MUXERS):
        return None
    # The pinned Linux/Windows builds ship ffprobe beside ffmpeg (audio length
    # checks use it); macOS's pinned build never had one.
    if not target.startswith("darwin") and not (
            (binary.parent / ("ffprobe.exe" if target.startswith("win32") else "ffprobe")).is_file()):
        return None
    devices_needed = FFMPEG_DEVICES.get(target.split("-")[0], ())
    if devices_needed:
        devices = _run(binary, "-hide_banner", "-devices")
        if not all(_listed(devices, d) for d in devices_needed):
            return None
    return HostTool(binary, found[2], _path_env(binary))


def _ripgrep(target: str) -> Optional[HostTool]:
    binary = _which("rg")
    if binary is None:
        return None
    found = _version(_run(binary, "--version"), r"ripgrep (\d+)\.(\d+)\S*")
    return HostTool(binary, found[2], _path_env(binary)) if _floor_ok(found, (14, 0)) else None


def _gh(target: str) -> Optional[HostTool]:
    binary = _which("gh")
    if binary is None:
        return None
    found = _version(_run(binary, "--version"), r"gh version (\d+)\.(\d+)\S*")
    return HostTool(binary, found[2], _path_env(binary)) if _floor_ok(found, (2, 40)) else None


GIT_FLOOR = (2, 45)


def git_for_windows_root(git_exe: Path) -> Optional[Path]:
    """The Git for Windows install root holding ``git_exe``, when it carries
    the same layout PortableGit gives OLYQA: cmd/git.exe and usr/bin/bash.exe
    (the agent's shell on Windows)."""
    for root in list(git_exe.parents)[:3]:
        if (root / "cmd" / "git.exe").is_file() and (root / "usr" / "bin" / "bash.exe").is_file():
            return root
    return None


def _git(target: str) -> Optional[HostTool]:
    if not target.startswith("win32"):
        return None  # POSIX never installs PM's git; it uses the system git already.
    binary = _which("git")
    if binary is None:
        return None
    root = git_for_windows_root(binary)
    if root is None:
        return None
    git_exe = root / "cmd" / "git.exe"
    found = _version(_run(git_exe, "--version"), r"git version (\d+)\.(\d+)\S*")
    if not _floor_ok(found, GIT_FLOOR):
        return None
    # Same PATH dirs PM's own git package composes.
    return HostTool(git_exe, found[2], {"PATH": [str(root / "cmd"), str(root / "usr" / "bin")]})


RULES: dict[str, Callable[[str], Optional[HostTool]]] = {
    "ffmpeg": _ffmpeg,
    "ripgrep": _ripgrep,
    "gh": _gh,
    "git": _git,
}


def probe(name: str, target: str) -> Optional[HostTool]:
    """A compatible tool already on this machine for package ``name``, or None
    (not reusable, opted out, not found, too old, or missing a feature)."""
    rule = RULES.get(name)
    if rule is None or disabled():
        return None
    from pm.store import current_target

    if target != current_target():
        return None  # Cross-target stages never look at this host's tools.
    try:
        return rule(target)
    except OSError:
        return None


def still_usable(fact: dict, target: str) -> bool:
    """Cheap startup check for a recorded host tool: same target, file still there,
    and the user has not since asked for pinned tools (then the next install downloads them)."""
    host = fact.get("host")
    return bool(host) and not disabled() and fact.get("target") == target and Path(host).is_file()


def unchanged(name: str, fact: dict, target: str) -> bool:
    """The full probe still picks the recorded binary at the recorded version."""
    host = probe(name, target)
    return host is not None and str(host.binary) == fact.get("host") \
        and host.version == fact.get("version") and host.env == fact.get("env")
