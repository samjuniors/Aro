"""Encrypted at-rest storage for provider API keys that used to sit in ``<home>/.env``.

Why: the beta.2 release notes list "Provider API keys are stored unencrypted" as a known issue.
``.env`` is plain text, so anything that can read the profile folder (a backup, a synced folder,
another account with read access, a stolen disk) can read every key.

What: provider credentials (``*_API_KEY`` plus a short list of provider tokens, see
:func:`is_vault_secret_name`) live in ``<home>/.env.encrypted`` instead. Each value is encrypted on
its own with the operating system's per-user key store; key NAMES stay readable so code that only
needs to know whether a key is set (setup status, the Desktop's cross-profile env scrub) never has
to decrypt anything.

Backends:
  - Windows: DPAPI (``CryptProtectData``, current-user scope) through ctypes, no extra dependency.
    The same Windows facility Electron's ``safeStorage`` (and so the Desktop's OLYQA Cloud sign-in
    store) is built on. Never prompts.
  - macOS / Linux: no backend yet. The keychain prompt problem described in the Desktop's
    ``secret-storage-policy.ts`` applies to a Python process too, so keys stay in ``.env`` there
    until an opt-in backend lands.

Read precedence: the vault is a layer UNDER ``.env``. A key written into ``.env`` by hand still
wins (and is moved into the vault on the next start), so editing ``.env`` keeps working for the
CLI, scripts and docs exactly as before.

Opt out: ``ARO_SECRET_STORAGE=plaintext`` stops new writes to the vault and moves every key it can
decrypt back into ``.env`` on the next start (see ``aro_cli.config.restore_vault_secrets_to_env``).

Honest limit: DPAPI protects the file at rest and from other Windows accounts. Any program running
as the same Windows user can still ask Windows to decrypt it. That is the same guarantee Electron's
``safeStorage`` gives the Desktop's own sign-in tokens.

Values are never logged; only key names are.
"""

from __future__ import annotations

import base64
import json
import logging
import os
import re
import sys
import threading
import time
from contextlib import contextmanager, suppress
from pathlib import Path
from typing import Dict, Iterable, List, Mapping, Optional, Set, Tuple, TypedDict

logger = logging.getLogger(__name__)

ENV_VAULT_FILENAME = ".env.encrypted"
STORAGE_MODE_ENV = "ARO_SECRET_STORAGE"  # "auto" (default) | "plaintext"
_FORMAT_VERSION = 1
_ENTROPY = b"aro.env-vault.v1"

_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")

# Provider credentials whose names do not end in ``_API_KEY`` (provider catalog ``api_key_env_vars``
# plus the well-known tool keys). Messaging-channel tokens (``*_BOT_TOKEN`` …) are deliberately NOT
# here: profile_channels edits those ``.env`` lines in place when channels move between profiles.
_EXTRA_SECRET_NAMES = frozenset({
    "ANTHROPIC_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN", "COPILOT_GITHUB_TOKEN", "GH_TOKEN", "GITHUB_TOKEN",
    "AWS_BEARER_TOKEN_BEDROCK", "AWS_SECRET_ACCESS_KEY", "HF_TOKEN", "FAL_KEY", "VOICE_TOOLS_OPENAI_KEY",
})

# Process-minted credentials that must never be persisted anywhere (see env_loader).
_NEVER_VAULT = frozenset({"HERMES_DASHBOARD_SESSION_TOKEN"})


class VaultError(Exception):
    """A vault failure that is safe to surface: never contains a secret value."""


# ---------------------------------------------------------------------------------------------
# Backends
# ---------------------------------------------------------------------------------------------


class _DpapiBackend:
    """Windows DPAPI, current-user scope, UI forbidden (never prompts)."""

    name = "dpapi"

    def __init__(self) -> None:
        import ctypes
        from ctypes import wintypes

        class _Blob(ctypes.Structure):
            _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

        self._ctypes = ctypes
        self._Blob = _Blob
        self._crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
        self._kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        blob_p = ctypes.POINTER(_Blob)
        for fn in (self._crypt32.CryptProtectData, self._crypt32.CryptUnprotectData):
            fn.argtypes = [blob_p, ctypes.c_void_p, blob_p, ctypes.c_void_p, ctypes.c_void_p,
                           wintypes.DWORD, blob_p]
            fn.restype = wintypes.BOOL
        self._kernel32.LocalFree.argtypes = [ctypes.c_void_p]
        self._kernel32.LocalFree.restype = ctypes.c_void_p

    def _in_blob(self, data: bytes):
        buf = self._ctypes.create_string_buffer(data, len(data))
        return self._Blob(len(data), self._ctypes.cast(buf, self._ctypes.POINTER(self._ctypes.c_char))), buf

    def _call(self, fn, data: bytes, what: str) -> bytes:
        ctypes = self._ctypes
        in_blob, _keep = self._in_blob(data)
        entropy, _keep_entropy = self._in_blob(_ENTROPY)
        out = self._Blob()
        CRYPTPROTECT_UI_FORBIDDEN = 0x1
        if not fn(ctypes.byref(in_blob), None, ctypes.byref(entropy), None, None,
                  CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(out)):
            raise VaultError(f"Windows DPAPI {what} failed (error {ctypes.get_last_error()})")
        try:
            return ctypes.string_at(out.pbData, out.cbData)
        finally:
            self._kernel32.LocalFree(ctypes.cast(out.pbData, ctypes.c_void_p))

    def protect(self, data: bytes) -> bytes:
        return self._call(self._crypt32.CryptProtectData, data, "encrypt")

    def unprotect(self, blob: bytes) -> bytes:
        return self._call(self._crypt32.CryptUnprotectData, blob, "decrypt")


_UNSET = object()
_BACKEND_OVERRIDE: object = _UNSET
_DEFAULT_BACKEND: object = _UNSET
_BACKEND_LOCK = threading.Lock()


def _default_backend():
    global _DEFAULT_BACKEND
    with _BACKEND_LOCK:
        if _DEFAULT_BACKEND is _UNSET:
            backend = None
            if sys.platform == "win32":
                try:
                    backend = _DpapiBackend()
                except Exception as exc:  # noqa: BLE001 — a missing crypt32 must not break startup
                    logger.warning("env vault: Windows DPAPI unavailable (%s); API keys stay in .env", exc)
            _DEFAULT_BACKEND = backend
        return _DEFAULT_BACKEND


def get_backend():
    """The active encryption backend, or None when this platform has none."""
    if _BACKEND_OVERRIDE is not _UNSET:
        return _BACKEND_OVERRIDE
    return _default_backend()


def set_backend_for_tests(backend: object = _UNSET) -> None:
    """Install a fake backend (``protect``/``unprotect``/``name``), ``None`` for "no backend", or
    call with no argument to go back to the platform default. Also drops the read cache."""
    global _BACKEND_OVERRIDE
    _BACKEND_OVERRIDE = backend
    clear_cache()


def storage_mode() -> str:
    """``plaintext`` when the user opted out with ``ARO_SECRET_STORAGE=plaintext``, else ``auto``."""
    return "plaintext" if os.environ.get(STORAGE_MODE_ENV, "").strip().lower() == "plaintext" else "auto"


def vault_enabled() -> bool:
    """True when new provider keys should be written to the vault."""
    return storage_mode() != "plaintext" and get_backend() is not None


class VaultStatus(TypedDict):
    mode: str
    backend: Optional[str]
    enabled: bool
    path: str
    stored: List[str]


def status(home: Path) -> VaultStatus:
    """Names-only summary for status / doctor output. Never decrypts."""
    backend = get_backend()
    return {
        "mode": storage_mode(),
        "backend": getattr(backend, "name", None),
        "enabled": vault_enabled(),
        "path": str(vault_path(home)),
        "stored": sorted(vault_names(home)),
    }


# ---------------------------------------------------------------------------------------------
# Which keys belong in the vault
# ---------------------------------------------------------------------------------------------


def is_vault_secret_name(name: str) -> bool:
    """Provider credential names that are stored encrypted."""
    if not name or not _NAME_RE.match(name):
        return False
    upper = name.upper()
    if upper in _NEVER_VAULT:
        return False
    return upper.endswith("_API_KEY") or upper in _EXTRA_SECRET_NAMES


def is_vault_eligible(name: str, value: Optional[str]) -> bool:
    """A name/value pair the vault can hold without changing what readers see.

    Left in ``.env``: empty values (``KEY=`` clears a slot on purpose), values that reference other
    variables (``${OTHER}`` is interpolated by the dotenv loader; vault values never are), and
    ``__PLACEHOLDER__`` markers external secret sources write."""
    if not is_vault_secret_name(name) or value is None:
        return False
    stripped = value.strip()
    if not stripped or "$" in value:
        return False
    if stripped.startswith("__") and stripped.endswith("__"):
        return False
    return True


# ---------------------------------------------------------------------------------------------
# File format: {"version": 1, "backend": "dpapi", "entries": {NAME: base64(ciphertext)}}
# ---------------------------------------------------------------------------------------------


def vault_path(home: Path) -> Path:
    return Path(home) / ENV_VAULT_FILENAME


_READ_CACHE: Dict[str, Tuple[tuple, Dict[str, str]]] = {}
_READ_CACHE_LOCK = threading.Lock()
_WARNED: Set[str] = set()
_THREAD_LOCK = threading.RLock()


def clear_cache() -> None:
    with _READ_CACHE_LOCK:
        _READ_CACHE.clear()


def _warn_once(key: str, message: str, *args) -> None:
    if key in _WARNED:
        return
    _WARNED.add(key)
    logger.warning(message, *args)


def _signature(path: Path) -> Optional[tuple]:
    try:
        st = path.stat()
    except OSError:
        return None
    return (st.st_mtime_ns, st.st_size, getattr(st, "st_ino", 0), getattr(st, "st_ctime_ns", 0))


def _load_doc(path: Path) -> Optional[dict]:
    """The parsed file, ``None`` when absent. Raises VaultError when present but unreadable."""
    try:
        raw = path.read_bytes()
    except FileNotFoundError:
        return None
    except OSError as exc:
        raise VaultError(f"cannot read {path.name}: {exc.strerror or exc}") from exc
    try:
        doc = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise VaultError(f"{path.name} is not valid JSON") from exc
    if not isinstance(doc, dict) or not isinstance(doc.get("entries", {}), dict):
        raise VaultError(f"{path.name} has an unexpected shape")
    return doc


def vault_names(home: Path) -> Set[str]:
    """Names stored in the vault, without decrypting. Empty when absent or unreadable."""
    try:
        doc = _load_doc(vault_path(home))
    except VaultError:
        return set()
    if not doc:
        return set()
    return {name for name, blob in doc.get("entries", {}).items() if isinstance(name, str) and isinstance(blob, str)}


def read_vault(home: Path) -> Dict[str, str]:
    """Decrypted ``{name: value}``. Fails soft: an absent file is ``{}``, an entry this account
    cannot decrypt (another user's or another machine's file, no backend on this platform) is
    skipped with a names-only warning. Memoised on the file's stat signature."""
    path = vault_path(home)
    sig = _signature(path)
    if sig is None:
        return {}
    key = str(path)
    with _READ_CACHE_LOCK:
        cached = _READ_CACHE.get(key)
        if cached is not None and cached[0] == sig:
            return dict(cached[1])
    try:
        doc = _load_doc(path)
    except VaultError as exc:
        _warn_once(f"doc:{key}", "env vault: %s; keys stored there are unavailable", exc)
        return {}
    values = _decrypt_entries(doc or {}, path)
    if _signature(path) == sig:
        with _READ_CACHE_LOCK:
            _READ_CACHE[key] = (sig, dict(values))
    return values


def _decrypt_entries(doc: dict, path: Path) -> Dict[str, str]:
    entries = doc.get("entries", {}) or {}
    if not entries:
        return {}
    backend = get_backend()
    stored_backend = doc.get("backend")
    if backend is None or (stored_backend and stored_backend != getattr(backend, "name", None)):
        _warn_once(f"backend:{path}", "env vault: %s was written with %s, which this system cannot "
                   "decrypt; %d stored key(s) unavailable", path.name, stored_backend or "an unknown backend",
                   len(entries))
        return {}
    values: Dict[str, str] = {}
    for name, blob in entries.items():
        if not isinstance(name, str) or not isinstance(blob, str):
            continue
        try:
            values[name] = backend.unprotect(base64.b64decode(blob, validate=True)).decode("utf-8")
        except Exception:  # noqa: BLE001 — one bad entry must not hide the others
            _warn_once(f"entry:{path}:{name}", "env vault: could not decrypt %s in %s", name, path.name)
    return values


# ---------------------------------------------------------------------------------------------
# Writes (thread + cross-process locked, atomic, verified)
# ---------------------------------------------------------------------------------------------


@contextmanager
def locked(home: Path):
    """Serialize vault read-modify-write cycles across threads AND processes (Desktop backend,
    gateway, CLI). Same lock shape as agent/vault_store.py."""
    fcntl = msvcrt = None
    try:
        import fcntl  # type: ignore[no-redef]
    except ImportError:  # pragma: no cover - Windows
        with suppress(ImportError):
            import msvcrt  # type: ignore[no-redef]
    with _THREAD_LOCK:
        home = Path(home)
        if not home.is_dir():  # never resurrect a deleted profile folder just to lock it
            raise VaultError(f"profile folder {home} does not exist")
        lock_path = home / (ENV_VAULT_FILENAME + ".lock")
        if msvcrt and (not lock_path.exists() or lock_path.stat().st_size == 0):
            lock_path.write_text(" ", encoding="utf-8")  # msvcrt needs a non-empty byte range to lock
        with open(lock_path, "r+" if msvcrt else "a+", encoding="utf-8") as fd:
            if fcntl:
                fcntl.flock(fd, fcntl.LOCK_EX)
            elif msvcrt:
                fd.seek(0)
                msvcrt.locking(fd.fileno(), msvcrt.LK_LOCK, 1)
            try:
                yield
            finally:
                with suppress(OSError):
                    if fcntl:
                        fcntl.flock(fd, fcntl.LOCK_UN)
                    elif msvcrt:
                        fd.seek(0)
                        msvcrt.locking(fd.fileno(), msvcrt.LK_UNLCK, 1)


def _doc_for_write(path: Path) -> dict:
    """The current document, or a fresh one. A corrupt file is moved aside (never silently
    overwritten) so whatever it held can still be inspected."""
    try:
        doc = _load_doc(path)
    except VaultError as exc:
        aside = path.with_name(f"{path.name}.corrupt-{int(time.time())}")
        with suppress(OSError):
            os.replace(path, aside)
        logger.warning("env vault: %s; moved it to %s and started a new one", exc, aside.name)
        doc = None
    return doc or {"version": _FORMAT_VERSION, "entries": {}}


def _write_doc(path: Path, doc: dict) -> None:
    from utils import atomic_write_bytes

    doc["version"] = _FORMAT_VERSION
    payload = json.dumps(doc, indent=2, sort_keys=True).encode("utf-8") + b"\n"
    atomic_write_bytes(path, payload, mode=0o600, fsync_dir=True)
    clear_cache()


def put_values(home: Path, values: Mapping[str, str], *, _locked: bool = False) -> None:
    """Encrypt and store *values*, then read them back through the backend and compare. Raises
    VaultError (nothing written) when there is no backend, encryption fails, or the round trip
    does not return the same text. Callers remove the plaintext copy only after this returns."""
    if not values:
        return
    backend = get_backend()
    if backend is None:
        raise VaultError("no encrypted storage backend on this system")
    for name, value in values.items():
        if not is_vault_secret_name(name) or not isinstance(value, str) or not value:
            raise VaultError(f"refusing to store {name!r} in the vault")
    encoded: Dict[str, str] = {}
    for name, value in values.items():
        blob = backend.protect(value.encode("utf-8"))
        if backend.unprotect(blob).decode("utf-8") != value:
            raise VaultError(f"round-trip check failed for {name}")
        encoded[name] = base64.b64encode(blob).decode("ascii")

    def _apply() -> None:
        path = vault_path(home)
        doc = _doc_for_write(path)
        stored = doc.get("backend")
        if stored and stored != backend.name and doc.get("entries"):
            raise VaultError(f"{path.name} was written with {stored}; refusing to mix backends")
        doc["backend"] = backend.name
        doc.setdefault("entries", {}).update(encoded)
        _write_doc(path, doc)
        stored_now = read_vault(home)
        missing = [n for n, v in values.items() if stored_now.get(n) != v]
        if missing:
            raise VaultError(f"verification after write failed for {', '.join(sorted(missing))}")

    if _locked:
        _apply()
    else:
        with locked(home):
            _apply()


def remove_names(home: Path, names: Iterable[str], *, _locked: bool = False) -> Set[str]:
    """Drop *names* from the vault (no decryption needed). Deletes the file when it ends up empty.
    Returns the names that were present."""
    wanted = {n for n in names if n}
    path = vault_path(home)
    if not wanted or not path.exists():
        return set()

    def _apply() -> Set[str]:
        try:
            doc = _load_doc(path)
        except VaultError as exc:
            _warn_once(f"doc:{path}", "env vault: %s; cannot remove keys from it", exc)
            return set()
        if not doc:
            return set()
        entries = doc.get("entries", {})
        removed = {n for n in wanted if n in entries}
        if not removed:
            return set()
        for name in removed:
            entries.pop(name, None)
        if entries:
            _write_doc(path, doc)
        else:
            with suppress(FileNotFoundError):
                path.unlink()
            clear_cache()
        return removed

    if _locked:
        return _apply()
    with locked(home):
        return _apply()
