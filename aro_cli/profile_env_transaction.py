"""Serialize profile dotenv mutations across Python processes."""

from contextlib import contextmanager
import os
from pathlib import Path
import stat

from pm.filesystem import lock_fd


@contextmanager
def profile_env_transaction(path: Path):
    """Lock a stable sibling rather than the inode replaced by atomic writes.

    This is an OS lock, not ownership of the filename. After a crash the next
    writer obtains the lock on the same file; nobody should unlink it to retry.
    Only cooperating readers/writers are coordinated.
    """
    failure = "Could not acquire the profile environment write lock. Retry when the profile is idle."
    lock = path.with_name(f"{path.name}.write.lock")
    fd = None
    try:
        try:
            try:
                previous = lock.lstat()
            except FileNotFoundError:
                previous = None
            if previous is not None and not stat.S_ISREG(previous.st_mode):
                raise OSError(failure)
            fd = os.open(lock, os.O_RDWR | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0), 0o600)
            opened = os.fstat(fd)
            current = lock.lstat()
            if (not stat.S_ISREG(current.st_mode) or opened.st_nlink != 1
                    or not opened.st_ino or not os.path.samestat(opened, current)
                    or not lock_fd(fd, wait=True, timeout=5.0)):
                raise OSError(failure)
            if not os.path.samestat(opened, lock.lstat()):
                raise OSError(failure)
        except OSError:
            raise OSError(failure) from None
        yield
    finally:
        if fd is not None:
            os.close(fd)


def update_profile_env_file(path: Path, values: dict[str, str], *, remove: tuple[str, ...] = ()) -> None:
    """Apply setup-time file edits without mirroring credentials to the calling process."""
    from aro_cli.config import (
        _env_line_defines_key, _quote_env_value, _read_env_lines, _write_env_lines,
        validate_env_var_name_for_write,
    )
    from aro_cli.provider_key_legacy_policy import LEGACY_WRITE_REFUSAL, OPENAI_SLOT, legacy_slot_revoked

    keys = dict.fromkeys((*values, *remove))
    if not keys:
        return
    for key in keys:
        validate_env_var_name_for_write(key)
    serialized = {key: _quote_env_value(value.replace("\r", "").replace("\n", "").replace("\x00", ""))
                  for key, value in values.items()}
    path.parent.mkdir(parents=True, exist_ok=True)
    with profile_env_transaction(path):
        protected = legacy_slot_revoked(path.parent, OPENAI_SLOT)
        if any(legacy_slot_revoked(path.parent, key) for key in keys):
            raise ValueError(LEGACY_WRITE_REFUSAL)
        exists = path.exists()
        lines = _read_env_lines(path) if exists else []
        if protected and any(_env_line_defines_key(line, OPENAI_SLOT, is_windows=True) for line in lines):
            raise ValueError("Protected OpenAI key cleanup is pending. Retry the vault migration before editing .env.")
        pending = serialized.copy()
        kept = []
        default_ending = "\n"
        for line in lines:
            ending = line[len(line.rstrip("\r\n")):]
            default_ending = ending or default_ending
            key = next((key for key in keys if _env_line_defines_key(line, key)), None)
            if key is None:
                kept.append(line)
            elif key in pending:
                kept.append(f"{key}={pending.pop(key)}{ending}")
        if pending and kept and not kept[-1].endswith(("\r", "\n")):
            kept[-1] += default_ending
        kept.extend(f"{key}={value}{default_ending}" for key, value in pending.items())
        if kept != lines:
            _write_env_lines(path, kept, preserve_mode=exists)
