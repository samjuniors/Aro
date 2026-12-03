"""Cross-process OS reader/exclusive leases keyed by canonical profile directory identity.

Implements ADR-0031 Stage 2 profile lease primitives without reading ``.env``, ``.op.env``,
``config.yaml``, or external secret vaults. Active leases are reference-counted per canonical
directory identity within the current process and backed by non-blocking OS shared/exclusive
locks on ``<profile_home>/.profile-reader.lock``.
"""

from __future__ import annotations

import atexit
from contextlib import contextmanager, suppress
from dataclasses import dataclass
import errno
import json
import os
from pathlib import Path
import stat
import sys
import threading
import time
from typing import Callable, Iterable, Iterator

_LOCK_FILENAME = ".profile-reader.lock"
_CLAIMS_DIRNAME = ".profile-reader-claims"
_CLAIM_LOCK_OFFSET = 0x40000000
_MAX_CLAIM_BYTES = 16 * 1024
_LOCK_POLL_SECONDS = 0.05


class ProfileLeaseError(RuntimeError):
    """Raised when a profile directory identity or OS reader/exclusive lease cannot be held."""


@dataclass
class _ActiveReaderLease:
    identity: tuple
    home: Path
    lock_path: Path
    fd: int
    claim_path: Path | None = None
    claim_fd: int | None = None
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


def _open_verified_lockfile(lock_path: Path, *, create: bool = True) -> int | None:
    """Open *lock_path* safely as a non-symlink regular file; raises ProfileLeaseError on tampering."""
    try:
        previous = lock_path.lstat()
    except FileNotFoundError:
        if not create:
            return None
        previous = None
    except OSError as exc:
        raise ProfileLeaseError(f"Cannot stat lockfile {lock_path}: {exc}") from exc
    if previous is not None and (not stat.S_ISREG(previous.st_mode) or _is_reparse_point(lock_path)):
        raise ProfileLeaseError(f"Unsafe profile lockfile target: {lock_path}")

    flags = os.O_RDWR | getattr(os, "O_NOFOLLOW", 0)
    if create:
        flags |= os.O_CREAT
    try:
        fd = os.open(lock_path, flags, 0o600)
    except FileNotFoundError:
        if not create:
            return None
        raise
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


def _lock_fd_mode(fd: int, *, exclusive: bool, timeout: float = 0.0, offset: int = 0) -> bool:
    """Acquire shared or exclusive non-blocking OS lock at *offset*; polls only up to *timeout*."""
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
        off_low = offset & 0xFFFFFFFF
        off_high = (offset >> 32) & 0xFFFFFFFF
        while True:
            ov = _OVERLAPPED(Offset=off_low, OffsetHigh=off_high)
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


def _unlock_and_close_fd(fd: int, *, offset: int = 0) -> None:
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
            ov = _OVERLAPPED(Offset=offset & 0xFFFFFFFF, OffsetHigh=(offset >> 32) & 0xFFFFFFFF)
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


def _verified_claims_dir(home: Path, *, create: bool) -> Path | None:
    """Return ``home/.profile-reader-claims`` after verifying it is not a symlink or reparse point."""
    claims_dir = home / _CLAIMS_DIRNAME
    try:
        info = claims_dir.lstat()
    except FileNotFoundError:
        if not create:
            return None
        claims_dir.mkdir(mode=0o700, exist_ok=True)
        info = claims_dir.lstat()
    except OSError as exc:
        raise ProfileLeaseError(f"Cannot inspect profile claims directory {claims_dir}: {exc}") from exc
    if not stat.S_ISDIR(info.st_mode) or _is_reparse_point(claims_dir):
        raise ProfileLeaseError(f"Unsafe profile claims directory: {claims_dir}")
    return claims_dir


def _current_process_create_time() -> float | None:
    try:
        from aro_cli.process_identity import _process_create_time

        return _process_create_time()
    except Exception:
        return None


def _current_protocol_version() -> str:
    try:
        from aro_bootstrap import SEC01_LEASE_PROTOCOL_VERSION

        return str(SEC01_LEASE_PROTOCOL_VERSION)
    except Exception:
        return "1"


def _current_process_exe() -> str:
    try:
        import psutil  # type: ignore

        return psutil.Process(os.getpid()).exe() or getattr(sys, "_base_executable", None) or sys.executable
    except Exception:
        return getattr(sys, "_base_executable", None) or sys.executable


def _acquire_claim_fd(home: Path, identity: tuple) -> tuple[Path, int]:
    """Create and exclusively lock this process's live v1 lease claim for *home*."""
    claims_dir = _verified_claims_dir(home, create=True)
    assert claims_dir is not None
    claim_path = claims_dir / f"{os.getpid()}.json"
    claim_fd = _open_verified_lockfile(claim_path, create=True)
    assert claim_fd is not None
    try:
        if not _lock_fd_mode(claim_fd, exclusive=True, timeout=0.0, offset=_CLAIM_LOCK_OFFSET):
            raise ProfileLeaseError(f"Could not lock profile lease claim {claim_path}.")
        payload = json.dumps(
            {
                "protocol": _current_protocol_version(),
                "pid": os.getpid(),
                "create_time": _current_process_create_time(),
                "profile_identity": list(identity),
                "exe": _current_process_exe(),
            },
            separators=(",", ":"),
        ).encode("utf-8")
        os.ftruncate(claim_fd, 0)
        os.lseek(claim_fd, 0, os.SEEK_SET)
        os.write(claim_fd, payload)
        return claim_path, claim_fd
    except Exception:
        _unlock_and_close_fd(claim_fd, offset=_CLAIM_LOCK_OFFSET)
        with suppress(OSError):
            os.unlink(claim_path)
        raise


def _release_lease_entry(entry: _ActiveReaderLease) -> None:
    if entry.claim_fd is not None:
        _unlock_and_close_fd(entry.claim_fd, offset=_CLAIM_LOCK_OFFSET)
    if entry.claim_path is not None:
        with suppress(OSError):
            os.unlink(entry.claim_path)
        with suppress(OSError):
            entry.claim_path.parent.rmdir()
    _unlock_and_close_fd(entry.fd)


def _normalize_exe(exe: str | None) -> str:
    if not exe:
        return ""
    try:
        return os.path.normcase(os.path.realpath(exe))
    except OSError:
        return os.path.normcase(exe)


def verify_process_lease_claim(
    home: str | Path,
    pid: int,
    *,
    create_time: float | None = None,
    exe: str | None = None,
    expected_protocol: str | None = None,
) -> dict | None:
    """Verify an active, OS-locked lease claim held by *pid* for *home*.

    Returns the parsed claim dictionary if and only if:
    - *home* resolves to a verified canonical profile identity;
    - ``<home>/.profile-reader-claims/<pid>.json`` exists as a regular non-reparse file;
    - an external live process currently holds the exclusive OS lock on the claim file;
    - the payload matches *pid*, *expected_protocol*, *home*'s canonical identity, and
      (when provided) *create_time* and *exe*.
    Returns ``None`` on missing, unlocked/stale, or mismatched claims.
    """
    target = Path(home).expanduser()
    if not target.exists():
        return None
    try:
        resolved = target.resolve()
        identity = canonical_profile_identity(resolved, ensure_dir=False)
        claims_dir = _verified_claims_dir(resolved, create=False)
    except ProfileLeaseError:
        return None
    if claims_dir is None:
        return None
    claim_path = claims_dir / f"{int(pid)}.json"
    try:
        fd = _open_verified_lockfile(claim_path, create=False)
    except ProfileLeaseError:
        return None
    if fd is None:
        return None
    we_locked = False
    try:
        we_locked = _lock_fd_mode(fd, exclusive=True, timeout=0.0, offset=_CLAIM_LOCK_OFFSET)
        if we_locked:
            # Unlocked claim file means no live process holds it (stale/crashed or forged).
            return None
        os.lseek(fd, 0, os.SEEK_SET)
        raw = os.read(fd, _MAX_CLAIM_BYTES + 1)
    except OSError:
        return None
    finally:
        if we_locked:
            _unlock_and_close_fd(fd, offset=_CLAIM_LOCK_OFFSET)
        else:
            with suppress(OSError):
                os.close(fd)
    if not raw or len(raw) > _MAX_CLAIM_BYTES:
        return None
    try:
        claim = json.loads(raw.decode("utf-8"))
    except (UnicodeError, ValueError):
        return None
    if not isinstance(claim, dict):
        return None
    want_proto = expected_protocol or _current_protocol_version()
    if str(claim.get("protocol") or "") != want_proto:
        return None
    if claim.get("pid") != int(pid):
        return None
    if claim.get("profile_identity") != list(identity):
        return None
    claim_ct = claim.get("create_time")
    if create_time is not None:
        if not isinstance(claim_ct, (int, float)) or abs(float(claim_ct) - float(create_time)) >= 2.0:
            return None
    if exe is not None and _normalize_exe(claim.get("exe")) != _normalize_exe(exe):
        return None
    return claim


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
        assert fd is not None
        try:
            if not _lock_fd_mode(fd, exclusive=False, timeout=timeout):
                raise ProfileLeaseError(
                    f"Profile '{resolved}' is held by an exclusive transition lease."
                )
            claim_path, claim_fd = _acquire_claim_fd(resolved, identity)
        except Exception:
            _unlock_and_close_fd(fd)
            raise
        _ACTIVE_READER_LEASES[identity] = _ActiveReaderLease(
            identity=identity,
            home=resolved,
            lock_path=lock_path,
            fd=fd,
            claim_path=claim_path,
            claim_fd=claim_fd,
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
        _release_lease_entry(entry)
        return True


def release_all_profile_leases() -> None:
    """Unlock and close every active reader lease held by this process."""
    with _LEASE_LOCK:
        entries = list(_ACTIVE_READER_LEASES.values())
        _ACTIVE_READER_LEASES.clear()
    for entry in entries:
        _release_lease_entry(entry)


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
