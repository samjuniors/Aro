"""Owned Python migration child for the real Electron/DPAPI Windows fixture."""

from pathlib import Path
import os
import sys

from aro_cli.provider_key_migration import migrate_legacy_provider_keys


def _exchange(line: str) -> str:
    sys.stdout.buffer.write(line.encode("utf-8") + b"\n")
    sys.stdout.buffer.flush()
    ack = sys.stdin.buffer.readline(2049)
    return ack.decode("utf-8") if ack.endswith(b"\n") else ""


def _contending_writer(home: Path) -> None:
    from aro_cli.config import save_env_value
    from pm.filesystem import lock_fd

    fd = os.open(home / ".env.write.lock", os.O_RDWR)
    try:
        assert not lock_fd(fd, wait=False), "the migration did not hold the writer lock"
    finally:
        os.close(fd)
    print("contended", flush=True)
    try:
        save_env_value("OPENAI_API_KEY", "fixture-must-not-be-written")
    except ValueError as error:
        assert "managed by OLYQA" in str(error)
    else:
        raise AssertionError("writer was not refused after the lock released")
    save_env_value("UNRELATED", "updated")


if __name__ == "__main__":
    if "--writer" in sys.argv[2:]:
        _contending_writer(Path(sys.argv[1]))
        raise SystemExit(0)
    try:
        # The fixture runner exclusively owns both temporary profile directories.
        slots = {"OPENAI_API_KEY", "ANTHROPIC_API_KEY"}
        assert not slots.intersection(os.environ)
        migrate_legacy_provider_keys(Path(sys.argv[1]).resolve(strict=True), slots, _exchange)
    except ValueError:
        print("Protected provider migration did not complete.", file=sys.stderr)
        raise SystemExit(2) from None
