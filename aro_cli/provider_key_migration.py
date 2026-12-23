"""Preparation and commit of legacy dotenv cleanup for the Windows Desktop vault.

Only an exclusive, profile-bound startup coordinator may invoke commit. The
ordinary CLI, dashboard and workers do not invoke this migration yet.
"""

from collections.abc import Callable, Collection, Mapping
from dataclasses import dataclass, field
from io import StringIO
import json
import os
from pathlib import Path
import re
import stat
from types import MappingProxyType
from uuid import uuid4

from dotenv.parser import parse_stream

from aro_cli.profile_env_transaction import profile_env_transaction
from aro_cli.provider_key_legacy_policy import OPENAI_SLOT, revoke_openai_legacy_slot
from utils import atomic_write_bytes

_MAX_ENV_BYTES = 1024 * 1024
_UNREADABLE = "Could not read legacy provider credentials safely; .env was not changed."
_AMBIGUOUS = "Legacy provider credentials are ambiguous; .env was not changed."
_CHANGED = "The profile's .env changed during migration. Retry with the profile idle."
_UNVERIFIED = "Protected provider credentials were not verified; .env was not changed."
_BOM = b"\xef\xbb\xbf"
_REFERENCE = re.compile(r"\$\{([A-Za-z_][A-Za-z0-9_]*)(?:\}|:-)")


@dataclass(frozen=True, repr=False)
class _EnvSnapshot:
    identity: tuple[int, int, int, int]
    data: bytes


def _file_version(info: os.stat_result) -> tuple[int, int, int, int]:
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or not info.st_ino:
        raise ValueError(_UNREADABLE)
    return info.st_dev, info.st_ino, info.st_mtime_ns, info.st_size


def _read_env(path: Path) -> _EnvSnapshot | None:
    try:
        before = _file_version(path.lstat())
        with path.open("rb") as source:
            if _file_version(os.fstat(source.fileno())) != before:
                raise ValueError(_CHANGED)
            data = source.read(_MAX_ENV_BYTES + 1)
            if len(data) > _MAX_ENV_BYTES:
                raise ValueError(_UNREADABLE)
            if _file_version(path.lstat()) != before or len(data) != before[3]:
                raise ValueError(_CHANGED)
        return _EnvSnapshot(before, data)
    except FileNotFoundError:
        return None
    except OSError:
        raise ValueError(_UNREADABLE) from None


@dataclass(frozen=True, repr=False)
class LegacyProviderKeyMigration:
    _path: Path
    _original: _EnvSnapshot = field(repr=False)
    _remaining: bytes = field(repr=False)
    credentials: Mapping[str, str] = field(repr=False)

    def commit(self, verified_slots: Collection[str], *, revoke_legacy: bool = False) -> None:
        """Commit only after the owning Electron child pipe confirmed all writes.

        Snapshot comparison protects against stale acknowledgments. The caller
        must also hold exclusive ownership of profile writes for the operation;
        ordinary external file editors do not honor OLYQA's profile ownership.
        """
        if set(verified_slots) != self.credentials.keys():
            raise ValueError(_UNVERIFIED)
        if _read_env(self._path) != self._original:
            raise ValueError(_CHANGED)
        try:
            if revoke_legacy:
                # Keep the deny marker even if cleanup fails or the process exits.
                revoke_openai_legacy_slot(self._path.parent)
            atomic_write_bytes(self._path, self._remaining, fsync_dir=True)
        except OSError:
            raise ValueError("Could not finish removing migrated provider entries from .env.") from None


def prepare_legacy_provider_keys(
    canonical_profile_home: Path, provider_slots: Collection[str]
) -> LegacyProviderKeyMigration | None:
    """Snapshot exact bytes; never interpolate secrets or mutate the environment."""
    path = canonical_profile_home / ".env"
    snapshot = _read_env(path)
    if snapshot is None or not snapshot.data:
        return None
    original = snapshot.data
    try:
        bindings = list(parse_stream(StringIO(original.decode("utf-8-sig"))))
    except UnicodeError:
        raise ValueError(_UNREADABLE) from None
    # Use the library's actual binding spans, including quoted/multiline
    # assignments. Keep all unrelated content byte-for-byte, including CRLF.
    if any(binding.error for binding in bindings):
        raise ValueError(_AMBIGUOUS)
    credentials: dict[str, str] = {}
    kept = []
    skipped_empty = set()
    slots = {slot.upper() for slot in provider_slots}
    for binding in bindings:
        slot = binding.key.upper() if binding.key else None
        if slot is None or slot not in slots:
            kept.append(binding.original.string)
            continue
        value = binding.value
        if not value:
            # An empty assignment can override a previous nonempty value. Do
            # not migrate duplicate or unset slots with ambiguous precedence.
            if slot in credentials:
                raise ValueError(_AMBIGUOUS)
            skipped_empty.add(slot)
            kept.append(binding.original.string)
            continue
        if slot in credentials or slot in skipped_empty or "${" in value or value.startswith("op://"):
            raise ValueError(_AMBIGUOUS)
        credentials[slot] = value
        # dotenv consumes preceding blank lines as part of a binding. Retain
        # them instead of conflating formatting with the credential entry.
        whitespace = binding.original.string[: len(binding.original.string) - len(binding.original.string.lstrip())]
        kept.append(whitespace[: whitespace.rfind("\n") + 1])
    if not credentials:
        return None
    remaining = "".join(kept)
    if any(name.upper() in credentials for name in _REFERENCE.findall(remaining)):
        raise ValueError(_AMBIGUOUS)
    prefix = _BOM if original.startswith(_BOM) else b""
    return LegacyProviderKeyMigration(path, snapshot, prefix + remaining.encode("utf-8"), MappingProxyType(credentials))


def exchange_legacy_provider_keys(
    plan: LegacyProviderKeyMigration, exchange: Callable[[str], str], *, revoke_legacy: bool = False
) -> None:
    """Offer exactly one snapshot over the exclusive child/startup pipe.

    No cleanup is authorized without a correlated, status-only acknowledgment
    of persisted readback. The transport must bound its wait and reads, and the
    caller must retain exclusive profile-write ownership through commit.
    """
    if not 1 <= len(plan.credentials) <= 8:
        raise ValueError(_UNVERIFIED)

    request_id = "aro-import:" + uuid4().hex
    try:
        request = json.dumps({
            "jsonrpc": "2.0", "id": request_id, "method": "aro.private.provider_key.import",
            "params": list(plan.credentials.items()),
        }, ensure_ascii=False, separators=(",", ":"))
        if len(request.encode("utf-8")) > 144 * 1024:
            raise ValueError(_UNVERIFIED)
        reply = exchange(request)
        del request
        if not isinstance(reply, str) or len(reply.encode("utf-8")) > 2048:
            raise ValueError(_UNVERIFIED)
        ack = json.loads(reply)
    except (OSError, ValueError, RecursionError):
        raise ValueError(_UNVERIFIED) from None

    if ack != {"jsonrpc": "2.0", "id": request_id, "result": list(plan.credentials)}:
        raise ValueError(_UNVERIFIED)
    plan.commit(ack["result"], revoke_legacy=revoke_legacy)


def _prune_legacy_openai_pool_if_present(home: Path) -> None:
    if not (home / "auth.json").is_file():
        return
    from aro_cli.credential_lifecycle import _prune_env_pool_entries
    from hermes_constants import reset_hermes_home_override, set_hermes_home_override

    token = set_hermes_home_override(home)
    try:
        _prune_env_pool_entries(OPENAI_SLOT)
    finally:
        reset_hermes_home_override(token)


def _execute_legacy_migration(
    home: Path, slots: Collection[str], exchange: Callable[[str], str]
) -> bool:
    plan = prepare_legacy_provider_keys(home, slots)
    if plan is None:
        return False
    if set(plan.credentials) != {OPENAI_SLOT}:
        raise ValueError(_UNVERIFIED)
    exchange_legacy_provider_keys(plan, exchange, revoke_legacy=True)
    _prune_legacy_openai_pool_if_present(home)
    return True


def migrate_legacy_provider_keys(
    home: Path, slots: Collection[str], exchange: Callable[[str], str]
) -> bool:
    """Keep the writer lease from before snapshot through acknowledgment and cleanup."""
    with profile_env_transaction(home / ".env"):
        return _execute_legacy_migration(home, slots, exchange)


def migrate_legacy_provider_keys_exclusive(
    home: Path,
    slots: Collection[str],
    exchange: Callable[[str], str],
    **preflight_kwargs,
) -> bool:
    """Run legacy provider migration only under an exclusive profile transition lease and census."""
    from aro_cli.provider_key_transition_preflight import exclusive_profile_transition

    with exclusive_profile_transition(home, **preflight_kwargs):
        return _execute_legacy_migration(home, slots, exchange)


def retire_legacy_openai_slot_exclusive(home: Path, **preflight_kwargs) -> bool:
    """Retire any legacy OpenAI dotenv/pool copy and stamp the local vault marker exclusively."""
    from aro_cli.provider_key_transition_preflight import exclusive_profile_transition

    with exclusive_profile_transition(home, **preflight_kwargs):
        had_legacy = False
        plan = prepare_legacy_provider_keys(home, [OPENAI_SLOT])
        if plan is not None and OPENAI_SLOT in plan.credentials:
            plan.commit(plan.credentials.keys(), revoke_legacy=True)
            had_legacy = True
        else:
            revoke_openai_legacy_slot(home)
        _prune_legacy_openai_pool_if_present(home)
        return had_legacy
