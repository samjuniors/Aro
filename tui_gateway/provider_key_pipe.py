"""Private inbound Windows Desktop RPC stream and provider-key rendezvous.

These replies are not registered with the renderer-facing dispatcher or replay
system. Never connect this endpoint to a WebSocket or a generic event sink.
"""
from __future__ import annotations

import os
import re
import sys
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path
from threading import Event, Lock, get_ident
from typing import TYPE_CHECKING
from unicodedata import category
from uuid import uuid4

if TYPE_CHECKING:
    from collections.abc import Callable
    from typing import TextIO

PIPE_ARG = "--aro-provider-key-pipe"
METHOD = "aro.private.provider_key"
_ID_PREFIX = "aro-key:"
_SLOT = re.compile(r"[A-Z_][A-Z0-9_]{0,127}", re.ASCII)
_MAX_KEY_BYTES = 8192
_MAX_PENDING = 16
_TIMEOUT = 3.0


def detach_windows_worker_stdin() -> TextIO:
    """Move the parent pipe off the inheritable Windows standard-input slot.

    Redirect both CRT fd 0 and the Win32 standard handle before startup can
    spawn anything. Only the worker's reader retains the non-inheritable pipe.
    """
    if os.name != "nt":
        raise RuntimeError("Protected provider-key transport requires Windows.")
    import ctypes
    import msvcrt
    from ctypes import wintypes

    fd = os.dup(sys.stdin.fileno())
    try:
        os.set_inheritable(fd, False)
        null = os.open(os.devnull, os.O_RDONLY)
        try:
            os.dup2(null, 0, inheritable=True)
            set_std_handle = ctypes.WinDLL("kernel32", use_last_error=True).SetStdHandle
            set_std_handle.argtypes = [wintypes.DWORD, wintypes.HANDLE]
            set_std_handle.restype = wintypes.BOOL
            if not set_std_handle(-10, msvcrt.get_osfhandle(0)):  # STD_INPUT_HANDLE
                raise OSError("Could not isolate the protected provider-key pipe.")
        finally:
            os.close(null)
        return os.fdopen(fd, "r", encoding="utf-8", errors="strict")
    except BaseException:
        os.close(fd)
        raise


class ProviderKeyUnavailable(RuntimeError):
    """A protected lookup failed; the caller must not fall back to plaintext."""


_UNAVAILABLE = "Protected provider credential is unavailable."
_INVALID_SCOPE = "Protected provider credentials are bound to the worker's launch profile."


@dataclass(repr=False)
class _Pending:
    ready: Event = field(default_factory=Event)
    value: str | None = None
    failed: bool = True


class ProviderKeyPipe:
    def __init__(self, home: Path, write: Callable[[dict], bool]) -> None:
        self._home = os.fspath(home.resolve(strict=True))
        self._write = write
        self._reader = get_ident()
        self._lock = Lock()
        self._pending: dict[str, _Pending] = {}
        self._closed = False

    def request(self, slot: str, active_home: Path) -> str | None:
        # A different routed session must not be able to borrow the launch key.
        try:
            active = os.fspath(active_home.resolve(strict=True))
        except (OSError, ValueError, RuntimeError):
            raise ProviderKeyUnavailable(_INVALID_SCOPE) from None
        if active != self._home:
            raise ProviderKeyUnavailable(_INVALID_SCOPE)
        if get_ident() == self._reader or not _SLOT.fullmatch(slot):
            raise ProviderKeyUnavailable(_UNAVAILABLE)
        request_id = _ID_PREFIX + uuid4().hex
        pending = _Pending()
        with self._lock:
            if self._closed or len(self._pending) >= _MAX_PENDING:
                raise ProviderKeyUnavailable(_UNAVAILABLE)
            self._pending[request_id] = pending
        try:
            try:
                sent = self._write({"jsonrpc": "2.0", "id": request_id, "method": METHOD, "params": {"slot": slot}})
            except OSError:
                raise ProviderKeyUnavailable(_UNAVAILABLE) from None
            if not sent or not pending.ready.wait(_TIMEOUT):
                raise ProviderKeyUnavailable(_UNAVAILABLE)
            with self._lock:
                if self._closed or pending.failed:
                    raise ProviderKeyUnavailable(_UNAVAILABLE)
                return pending.value
        finally:
            with self._lock:
                self._pending.pop(request_id, None)
                pending.value = None

    def consume(self, frame: object) -> bool:
        """Consume even late or invalid frames in the reserved ID namespace."""
        if not isinstance(frame, dict):
            return False
        request_id = frame.get("id")
        if not isinstance(request_id, str) or not request_id.startswith(_ID_PREFIX):
            return False
        with self._lock:
            pending = self._pending.get(request_id)
            if pending is None or pending.ready.is_set():
                return True
            if frame.get("jsonrpc") == "2.0" and frame.keys() == {"jsonrpc", "id", "result"}:
                value = frame["result"]
                if value is None or _is_key(value):
                    pending.value = value
                    pending.failed = False
            pending.ready.set()
        return True

    def close(self) -> None:
        with self._lock:
            self._closed = True
            for pending in self._pending.values():
                pending.value = None
                pending.failed = True
                pending.ready.set()
            self._pending.clear()


def _is_key(value: object) -> bool:
    return (
        isinstance(value, str) and 0 < len(value) <= _MAX_KEY_BYTES
        and all(category(char) not in {"Cc", "Cs"} for char in value)
        and len(value.encode("utf-8")) <= _MAX_KEY_BYTES
    )


# Installed only while the single-profile stdio worker owns its private reader.
_owned_pipe: ProviderKeyPipe | None = None


@contextmanager
def bind_provider_key_pipe(pipe: ProviderKeyPipe):
    global _owned_pipe
    if _owned_pipe is not None:
        raise RuntimeError("A protected provider pipe is already installed.")
    _owned_pipe = pipe
    try:
        yield
    finally:
        pipe.close()
        _owned_pipe = None


def current_provider_key_pipe() -> ProviderKeyPipe | None:
    return _owned_pipe
