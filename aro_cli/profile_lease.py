"""Cross-process OS reader/exclusive leases keyed by canonical profile directory identity.

Implements ADR-0031 Stage 2 profile lease primitives without reading ``.env``, ``.op.env``,
``config.yaml``, or external secret vaults. Active leases are reference-counted per canonical
directory identity within the current process and backed by non-blocking OS shared/exclusive
locks on ``<profile_home>/.profile-reader.lock``.
"""

from __future__ import annotations

import atexit
from contextlib import contextmanager
from dataclasses import dataclass
import errno
import os
from pathlib import Path
import stat
import sys
import threading
import time
from typing import Callable, Iterable, Iterator

_LOCK_FILENAME = ".profile-reader.lock"
_LOCK_POLL_SECONDS = 0.05


class ProfileLeaseError(RuntimeError):
    """Raised when a profile directory identity or OS reader/exclusive lease cannot be held."""


@dataclass
class _ActiveReaderLease:
    identity: tuple
    home: Path
    lock_path: Path
    fd: int
    refcount: int = 1


_LEASE_LOCK = threading.RLock()
_ACTIVE_READER_LEASES: dict[tuple, _ActiveReaderLease] = {}


def _is_reparse_point(path: Path) -> bool:
    if sys.platform != "win32":
        return False
    try:
        st = path.lstat()
    except FileNotFoundError:
        return False
    attrs = getattr(st, "st_file_attributes", 0)
    reparse_flag = getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400)
    tag = getattr(st, "st_reparse_tag", 0)
    return bool(attrs & reparse_flag) or bool(tag)


def _win32_directory_identity(path: Path) -> tuple:
    import ctypes
    from ctypes import wintypes

    class _BY_HANDLE_FILE_INFORMATION(ctypes.Structure):
        _fields_ = [
            ("dwFileAttributes", wintypes.DWORD),
            ("ftCreationTime", wintypes.FILETIME),
            ("ftLastAccessTime", wintypes.FILETIME),
            ("ftLastWriteTime", wintypes.FILETIME),
            ("dwVolumeSerialNumber", wintypes.DWORD),
            ("nFileSizeHigh", wintypes.DWORD),
            ("nFileSizeLow", wintypes.DWORD),
            ("nNumberOfLinks", wintypes.DWORD),
            ("nFileIndexHigh", wintypes.DWORD),
            ("nFileIndexLow", wintypes.DWORD),
        ]

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    create_file = kernel32.CreateFileW
    create_file.restype = wintypes.HANDLE
    create_file.argtypes = [
        wintypes.LPCWSTR,
        wintypes.DWORD,
        wintypes.DWORD,
        wintypes.LPVOID,
        wintypes.DWORD,
        wintypes.DWORD,
        wintypes.HANDLE,
    ]
    get_info = kernel32.GetFileInformationByHandle
    get_info.restype = wintypes.BOOL
    get_info.argtypes = [wintypes.HANDLE, ctypes.POINTER(_BY_HANDLE_FILE_INFORMATION)]
    close_handle = kernel32.CloseHandle
    close_handle.restype = wintypes.BOOL
    close_handle.argtypes = [wintypes.HANDLE]

    invalid_handle = ctypes.c_void_p(-1).value
    share_all = 0x00000001 | 0x00000002 | 0x00000004
    open_existing = 3
    backup_semantics = 0x02000000
    handle = create_file(str(path), 0, share_all, None, open_existing, backup_semantics, None)
    if handle == invalid_handle:
        err = ctypes.get_last_error()
        raise ProfileLeaseError(f"Cannot inspect Windows directory handle for {path}: winerror={err}")
    try:
        info = _BY_HANDLE_FILE_INFORMATION()
        if not get_info(handle, ctypes.byref(info)):
            err = ctypes.get_last_error()
            raise ProfileLeaseError(f"GetFileInformationByHandle failed for {path}: winerror={err}")
        dir_flag = getattr(stat, "FILE_ATTRIBUTE_DIRECTORY", 0x10)
        if not (int(info.dwFileAttributes) & dir_flag):
            raise ProfileLeaseError(f"Profile target is not a directory: {path}")
        return (
            "win32",
            int(info.dwVolumeSerialNumber),
            int(info.nFileIndexHigh),
            int(info.nFileIndexLow),
        )
    finally:
        close_handle(handle)


def canonical_profile_identity(home: str | Path, *, ensure_dir: bool = False) -> tuple:
    """Return the stable OS file identity for *home*, failing closed if unreadable or non-dir."""
    target = Path(home).expanduser()
    if ensure_dir:
        target.mkdir(parents=True, exist_ok=True)
    try:
        resolved = target.resolve(strict=True)
    except OSError as exc:
        raise ProfileLeaseError(f"Profile directory unavailable ({target}): {exc}") from exc
    if not resolved.is_dir():
        raise ProfileLeaseError(f"Profile target is not a directory: {resolved}")
    if sys.platform == "win32":
        return _win32_directory_identity(resolved)
    st = os.stat(resolved)
    if not stat.S_ISDIR(st.st_mode):
        raise ProfileLeaseError(f"Profile target is not a directory: {resolved}")
    return ("posix", int(st.st_dev), int(st.st_ino))


def _open_verified_lockfile(lock_path: Path) -> int:
    """Open *lock_path* safely as a non-symlink regular file; raises ProfileLeaseError on tampering."""
    try:
        previous = lock_path.lstat()
    except FileNotFoundError:
        previous = None
    except OSError as exc:
        raise ProfileLeaseError(f"Cannot stat lockfile {lock_path}: {exc}") from exc
    if previous is not None and (not stat.S_ISREG(previous.st_mode) or _is_reparse_point(lock_path)):
        raise ProfileLeaseError(f"Unsafe profile lockfile target: {lock_path}")

    flags = os.O_RDWR | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0)
    try:
        fd = os.open(lock_path, flags, 0o600)
    except OSError as exc:
        raise ProfileLeaseError(f"Cannot open lockfile {lock_path}: {exc}") from exc
    try:
        opened = os.fstat(fd)
        current = lock_path.lstat()
        if (
            not stat.S_ISREG(current.st_mode)
            or _is_reparse_point(lock_path)
            or opened.st_nlink != 1
            or not os.path.samestat(opened, current)
        ):
            raise ProfileLeaseError(f"Lockfile changed unexpectedly during open: {lock_path}")
        return fd
    except Exception:
        os.close(fd)
        raise


def _lock_fd_mode(fd: int, *, exclusive: bool, timeout: float = 0.0) -> bool:
    """Acquire shared or exclusive non-blocking OS lock on byte 0; polls only up to *timeout*."""
    deadline = time.monotonic() + max(0.0, float(timeout))
    if sys.platform == "win32":
        import ctypes
        from ctypes import wintypes
        import msvcrt

        class _OVERLAPPED(ctypes.Structure):
            _fields_ = [
                ("Internal", ctypes.c_size_t),
                ("InternalHigh", ctypes.c_size_t),
                ("Offset", wintypes.DWORD),
                ("OffsetHigh", wintypes.DWORD),
                ("hEvent", wintypes.HANDLE),
            ]

        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        lock_file_ex = kernel32.LockFileEx
        lock_file_ex.restype = wintypes.BOOL
        lock_file_ex.argtypes = [
            wintypes.HANDLE,
            wintypes.DWORD,
            wintypes.DWORD,
            wintypes.DWORD,
            wintypes.DWORD,
            ctypes.POINTER(_OVERLAPPED),
        ]
        handle = msvcrt.get_osfhandle(fd)
        # LOCKFILE_FAIL_IMMEDIATELY=0x1, LOCKFILE_EXCLUSIVE_LOCK=0x2
        flags = 0x1 | (0x2 if exclusive else 0)
        error_lock_violation = 33
        while True:
            ov = _OVERLAPPED()
            if lock_file_ex(handle, flags, 0, 1, 0, ctypes.byref(ov)):
                return True
            err = ctypes.get_last_error()
            if err not in (error_lock_violation, errno.EACCES):
                raise OSError(err, f"LockFileEx failed with winerror={err}")
            if timeout <= 0.0 or time.monotonic() >= deadline:
                return False
            time.sleep(_LOCK_POLL_SECONDS)
    else:
        import fcntl

        op = (fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH) | fcntl.LOCK_NB
        while True:
            try:
                fcntl.flock(fd, op)
                return True
            except BlockingIOError:
                if timeout <= 0.0 or time.monotonic() >= deadline:
                    return False
                time.sleep(_LOCK_POLL_SECONDS)


def _unlock_and_close_fd(fd: int) -> None:
    try:
        if sys.platform == "win32":
            import ctypes
            from ctypes import wintypes
            import msvcrt

            class _OVERLAPPED(ctypes.Structure):
                _fields_ = [
                    ("Internal", ctypes.c_size_t),
                    ("InternalHigh", ctypes.c_size_t),
                    ("Offset", wintypes.DWORD),
                    ("OffsetHigh", wintypes.DWORD),
                    ("hEvent", wintypes.HANDLE),
                ]

            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            unlock_file_ex = kernel32.UnlockFileEx
            unlock_file_ex.restype = wintypes.BOOL
            unlock_file_ex.argtypes = [
                wintypes.HANDLE,
                wintypes.DWORD,
                wintypes.DWORD,
                wintypes.DWORD,
                ctypes.POINTER(_OVERLAPPED),
            ]
            ov = _OVERLAPPED()
            try:
                handle = msvcrt.get_osfhandle(fd)
                unlock_file_ex(handle, 0, 1, 0, ctypes.byref(ov))
            except Exception:
                pass
        else:
            import fcntl

            try:
                fcntl.flock(fd, fcntl.LOCK_UN)
            except Exception:
                pass
    finally:
        try:
            os.close(fd)
        except OSError:
            pass


def acquire_profile_reader_lease(
    home: str | Path,
    *,
    ensure_dir: bool = False,
    timeout: float = 0.0,
) -> bool:
    """Acquire an OS-shared reader lease on *home* keyed by canonical directory identity.

    Returns ``False`` without creating directories when ``ensure_dir`` is False and
    *home* does not yet exist on disk. Raises :class:`ProfileLeaseError` if *home*
    exists but cannot be leased (for example, an exclusive transition lease is active).
    """
    target = Path(home).expanduser()
    if not ensure_dir and not target.exists():
        return False
    resolved = target.resolve()
    identity = canonical_profile_identity(resolved, ensure_dir=ensure_dir)
    lock_path = resolved / _LOCK_FILENAME
    with _LEASE_LOCK:
        existing = _ACTIVE_READER_LEASES.get(identity)
        if existing is not None:
            existing.refcount += 1
            return True
        fd = _open_verified_lockfile(lock_path)
        try:
            if not _lock_fd_mode(fd, exclusive=False, timeout=timeout):
                raise ProfileLeaseError(
                    f"Profile '{resolved}' is held by an exclusive transition lease."
                )
        except Exception:
            os.close(fd)
            raise
        _ACTIVE_READER_LEASES[identity] = _ActiveReaderLease(
            identity=identity,
            home=resolved,
            lock_path=lock_path,
            fd=fd,
            refcount=1,
        )
        return True


def acquire_profile_reader_leases(
    homes: Iterable[str | Path],
    *,
    ensure_dir: bool = False,
    timeout: float = 0.0,
) -> list[Path]:
    """Acquire reader leases for every home in *homes*, rolling back newly taken leases on error."""
    acquired: list[Path] = []
    seen_resolved: set[Path] = set()
    try:
        for raw_home in homes:
            target = Path(raw_home).expanduser()
            resolved = target.resolve() if target.exists() or ensure_dir else target
            if resolved in seen_resolved:
                continue
            seen_resolved.add(resolved)
            if acquire_profile_reader_lease(target, ensure_dir=ensure_dir, timeout=timeout):
                acquired.append(resolved)
        return acquired
    except Exception:
        for rolled_back in reversed(acquired):
            release_profile_reader_lease(rolled_back)
        raise


def release_profile_reader_lease(home: str | Path, *, force: bool = False) -> bool:
    """Decrement and release a held reader lease for *home*; returns True when released."""
    target = Path(home).expanduser()
    if not target.exists():
        return False
    try:
        resolved = target.resolve()
        identity = canonical_profile_identity(resolved, ensure_dir=False)
    except ProfileLeaseError:
        resolved = target.resolve()
        identity = None
    with _LEASE_LOCK:
        entry = _ACTIVE_READER_LEASES.get(identity) if identity is not None else None
        if entry is None:
            entry = next((v for v in _ACTIVE_READER_LEASES.values() if v.home == resolved), None)
        if entry is None:
            return False
        if not force and entry.refcount > 1:
            entry.refcount -= 1
            return False
        _ACTIVE_READER_LEASES.pop(entry.identity, None)
        _unlock_and_close_fd(entry.fd)
        return True


def release_all_profile_leases() -> None:
    """Unlock and close every active reader lease held by this process."""
    with _LEASE_LOCK:
        entries = list(_ACTIVE_READER_LEASES.values())
        _ACTIVE_READER_LEASES.clear()
    for entry in entries:
        _unlock_and_close_fd(entry.fd)


atexit.register(release_all_profile_leases)


def is_profile_lease_held(home: str | Path) -> bool:
    """Return True if this process currently holds a reader lease for *home*."""
    target = Path(home).expanduser()
    if not target.exists():
        return False
    try:
        identity = canonical_profile_identity(target, ensure_dir=False)
    except ProfileLeaseError:
        return False
    with _LEASE_LOCK:
        return identity in _ACTIVE_READER_LEASES


def active_profile_leases() -> list[dict]:
    """Return a read-only snapshot of active in-process reader leases."""
    with _LEASE_LOCK:
        return [
            {"identity": e.identity, "home": str(e.home), "refcount": e.refcount}
            for e in _ACTIVE_READER_LEASES.values()
        ]


@contextmanager
def exclusive_profile_lease(
    home: str | Path,
    *,
    ensure_dir: bool = False,
    timeout: float = 0.0,
) -> Iterator[tuple]:
    """Acquire an exclusive transition lease for *home* (fails if any reader holds it)."""
    resolved = Path(home).expanduser().resolve()
    identity = canonical_profile_identity(resolved, ensure_dir=ensure_dir)
    with _LEASE_LOCK:
        if identity in _ACTIVE_READER_LEASES:
            raise ProfileLeaseError(
                f"Cannot acquire exclusive lease for '{resolved}': current process holds a reader lease."
            )
    fd = _open_verified_lockfile(resolved / _LOCK_FILENAME)
    try:
        if not _lock_fd_mode(fd, exclusive=True, timeout=timeout):
            raise ProfileLeaseError(
                f"Cannot acquire exclusive lease for '{resolved}': active reader or coordinator lock held."
            )
        yield identity
    finally:
        _unlock_and_close_fd(fd)


def ensure_profile_lease_and_dotenv(
    hermes_home: str | Path | None = None,
    *,
    project_env: Path | None = None,
    loader: Callable[..., list[Path]] | None = None,
) -> list[Path]:
    """Acquire a shared reader lease for *hermes_home* (when present on disk), then hydrate dotenv."""
    from hermes_constants import get_hermes_home

    home = Path(hermes_home).expanduser() if hermes_home is not None else Path(get_hermes_home()).expanduser()
    acquire_profile_reader_lease(home, ensure_dir=False)
    if loader is None:
        from aro_cli.env_loader import load_hermes_dotenv as loader
    return loader(hermes_home=home, project_env=project_env)
