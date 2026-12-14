"""Pre-dotenv exclusive SEC-01 provider-key migration & retirement entrypoint.

Invoked by trusted Electron main before spawning the local Windows worker (or
when Settings writes/removes an OpenAI key on an unretired profile). Registers
the Stage-1 SEC-01 lease protocol at import time without loading dotenv.
"""

from __future__ import annotations

import aro_bootstrap

aro_bootstrap.register_sec01_bootstrap_protocol()

import argparse
import os
from pathlib import Path
import sys


def _stdio_exchange(line: str) -> str:
    sys.stdout.buffer.write(line.encode("utf-8") + b"\n")
    sys.stdout.buffer.flush()
    ack = sys.stdin.buffer.readline(2049)
    return ack.decode("utf-8") if ack.endswith(b"\n") else ""


def _parse_trusted_pids(raw_values: list[str]) -> list[tuple[int, float] | int]:
    trusted: list[tuple[int, float] | int] = []
    for item in raw_values:
        text = str(item).strip()
        if not text:
            continue
        if ":" in text:
            pid_part, ct_part = text.split(":", 1)
            trusted.append((int(pid_part), float(ct_part)))
        else:
            trusted.append(int(text))
    return trusted


def _expand_trusted_electron_pids(
    trusted: list[tuple[int, float] | int],
    *,
    main_pid: int | None,
) -> list[tuple[int, float] | int]:
    """Attach exact (pid, create_time) verification for Electron main and its Chromium helpers."""
    if not trusted and main_pid is None:
        return []
    try:
        import psutil  # type: ignore
    except Exception:
        return trusted

    by_pid: dict[int, float] = {}
    for entry in trusted:
        if isinstance(entry, tuple):
            by_pid[entry[0]] = entry[1]
        else:
            try:
                by_pid[entry] = float(psutil.Process(entry).create_time())
            except Exception:
                continue
    main_ct: float | None = None
    if main_pid is not None and main_pid > 0:
        try:
            main_ct = float(psutil.Process(main_pid).create_time())
            by_pid.setdefault(main_pid, main_ct)
        except Exception:
            main_ct = None

    # Chromium/Electron spawns internal utility/GPU/renderer/crashpad children
    # directly under main_pid; trust those verified helper children by (pid, ct).
    if by_pid:
        parent_ids = set(by_pid)
        for proc in psutil.process_iter(["pid", "ppid", "create_time", "cmdline"]):
            try:
                pid = int(proc.info["pid"])
                if pid in by_pid:
                    continue
                ppid = int(proc.info.get("ppid") or 0)
                if ppid not in parent_ids:
                    continue
                cmdline = proc.info.get("cmdline") or []
                if any(str(tok).startswith("--type=") for tok in cmdline):
                    by_pid[pid] = float(proc.info["create_time"])
            except Exception:
                continue
    return list(by_pid.items())


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="aro-provider-key-migrate")
    parser.add_argument("--profile-home", required=True)
    parser.add_argument("--mode", choices=("migrate", "retire"), default="migrate")
    parser.add_argument("--trusted-pid", action="append", default=[])
    args = parser.parse_args(argv)

    home = Path(args.profile_home).resolve(strict=True)
    from aro_cli.provider_key_legacy_policy import OPENAI_SLOT
    from aro_cli.provider_key_migration import (
        migrate_legacy_provider_keys_exclusive,
        retire_legacy_openai_slot_exclusive,
    )
    from aro_cli.provider_key_transition_preflight import TransitionPreflightBlocked

    trusted = _expand_trusted_electron_pids(
        _parse_trusted_pids(args.trusted_pid),
        main_pid=os.getppid(),
    )

    try:
        if args.mode == "retire":
            retire_legacy_openai_slot_exclusive(home, trusted_pids=trusted)
        else:
            migrate_legacy_provider_keys_exclusive(
                home,
                {OPENAI_SLOT},
                _stdio_exchange,
                trusted_pids=trusted,
            )
    except TransitionPreflightBlocked as exc:
        # 3 = another process holds the profile; Electron may start on the existing
        # dotenv key and retry later. Every other failure stays 2 (fail closed).
        print(f"{exc.reason_code}: {exc}", file=sys.stderr)
        return 3
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
