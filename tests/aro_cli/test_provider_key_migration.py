"""Security regression tests for verified legacy credential cleanup."""

import json
import os
from pathlib import Path
from queue import Queue
import subprocess
import sys
from threading import Thread

import pytest

from aro_cli.provider_key_migration import (
    exchange_legacy_provider_keys, migrate_legacy_provider_keys, prepare_legacy_provider_keys,
)


def test_cleanup_waits_for_verified_snapshot_and_preserves_unrelated_bytes(tmp_path):
    path = tmp_path / ".env"
    remaining = b"\xef\xbb\xbf# heading\r\n\r\nBOT_TOKEN=unrelated # preserve\r\n"
    original = remaining.replace(b"BOT_TOKEN", b"export OPENAI_API_KEY = 'fixture#value' # legacy\r\nBOT_TOKEN")
    path.write_bytes(original)
    slots = {"OPENAI_API_KEY"}
    plan = prepare_legacy_provider_keys(tmp_path, slots)
    assert plan is not None
    assert dict(plan.credentials) == {"OPENAI_API_KEY": "fixture#value"}
    assert "fixture#value" not in repr(plan)
    with pytest.raises(ValueError, match="not verified"):
        plan.commit([])
    assert path.read_bytes() == original

    # An atomic replacement with byte-identical content is also a new snapshot.
    replacement = tmp_path / "replacement"
    replacement.write_bytes(original)
    replacement.replace(path)
    with pytest.raises(ValueError, match="changed during migration"):
        plan.commit(slots)
    assert path.read_bytes() == original

    # Simulate the operator editing the file after Electron received an offer.
    path.write_bytes(original + b"NEW_SETTING=kept\n")
    with pytest.raises(ValueError, match="changed during migration"):
        plan.commit(slots)
    retry = prepare_legacy_provider_keys(tmp_path, slots)
    assert retry is not None
    assert retry.credentials == plan.credentials
    retry.commit(slots)
    assert path.read_bytes() == remaining + b"NEW_SETTING=kept\n"
    assert prepare_legacy_provider_keys(tmp_path, slots) is None


@pytest.mark.parametrize(
    "tail",
    [b"openai_api_key=conflicting\n", b"OTHER=${OPENAI_API_KEY}\n", b"BROKEN='unterminated\n",
     b"ANTHROPIC_API_KEY=op://vault/item/fixture\n"],
)
def test_ambiguous_legacy_state_never_changes_files_or_prints_secrets(tmp_path, capsys, tail):
    path = tmp_path / ".env"
    original = b"OPENAI_API_KEY=fixture-never-log-this\n" + tail
    path.write_bytes(original)
    with pytest.raises(ValueError, match="ambiguous") as error:
        prepare_legacy_provider_keys(tmp_path, {"OPENAI_API_KEY", "ANTHROPIC_API_KEY"})
    assert "fixture-never-log-this" not in str(error.value)
    assert path.read_bytes() == original
    assert capsys.readouterr() == ("", "")


def test_migration_ignores_stale_or_non_status_acknowledgments(tmp_path):
    path = tmp_path / ".env"
    slot = "OPENAI_API_KEY"
    original = b"OPENAI_API_KEY=fixture-never-echo\n"
    path.write_bytes(original)
    plan = prepare_legacy_provider_keys(tmp_path, {slot})
    assert plan is not None
    captured = []

    def capture(line):
        offer = json.loads(line)
        captured.append({"jsonrpc": "2.0", "id": offer["id"], "result": [slot]})
        return ""  # The first child did not receive a reply.

    with pytest.raises(ValueError, match="not verified"):
        exchange_legacy_provider_keys(plan, capture)
    with pytest.raises(ValueError, match="not verified"):
        exchange_legacy_provider_keys(plan, lambda _line: json.dumps(captured[0]))

    def reply_with_extra(line):
        offer = json.loads(line)
        return json.dumps({"jsonrpc": "2.0", "id": offer["id"], "result": [slot], "data": "unexpected"})

    with pytest.raises(ValueError, match="not verified"):
        exchange_legacy_provider_keys(plan, reply_with_extra)
    assert path.read_bytes() == original


def test_real_concurrent_writer_cannot_resurrect_retired_slot(tmp_path, monkeypatch):
    from agent.secret_scope import get_secret, load_env_file
    from aro_cli.config import save_env_value
    from aro_cli.env_loader import load_hermes_dotenv
    from aro_cli.provider_key_legacy_policy import OPENAI_SLOT

    a = tmp_path / "a"
    b = tmp_path / "b"
    a.mkdir()
    b.mkdir()
    env_file = a / ".env"
    original = b"\xef\xbb\xbf# keep spacing  \r\nOPENAI_API_KEY=fixture-old\r\n  OTHER = different  \nUNRELATED=before\r\n"
    env_file.write_bytes(original)
    (b / ".env").write_bytes(b"OPENAI_API_KEY=fixture-other-profile\n")
    monkeypatch.setenv("HERMES_HOME", str(a))
    assert load_env_file(env_file)[OPENAI_SLOT] == "fixture-old"
    fixture = Path(__file__).with_name("provider_key_migration_fixture.py")
    repo = fixture.parents[2]
    writer = None

    def acknowledge(offer):
        nonlocal writer
        child_env = {**os.environ, "PYTHONPATH": str(repo)}
        writer = subprocess.Popen(
            [sys.executable, str(fixture), str(a), "--writer"], cwd=repo, env=child_env,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        status = Queue()
        Thread(target=lambda: status.put(writer.stdout.readline()), daemon=True).start()
        assert status.get(timeout=4).strip() == "contended"
        assert env_file.read_bytes() == original
        return json.dumps({"jsonrpc": "2.0", "id": json.loads(offer)["id"], "result": [OPENAI_SLOT]})

    try:
        assert migrate_legacy_provider_keys(a, {OPENAI_SLOT}, acknowledge)
        _, stderr = writer.communicate(timeout=6)
        assert writer.returncode == 0, stderr
    finally:
        if writer is not None and writer.poll() is None:
            writer.kill()
            writer.communicate(timeout=6)

    assert env_file.read_bytes() == b"\xef\xbb\xbf# keep spacing  \r\n  OTHER = different  \nUNRELATED=updated\r\n"
    assert OPENAI_SLOT not in load_env_file(env_file)
    # A leftover entry simulates interrupted cleanup; an inherited value must not win either.
    env_file.write_bytes(original)
    monkeypatch.setenv(OPENAI_SLOT, "fixture-inherited")
    assert OPENAI_SLOT not in load_env_file(env_file)
    assert get_secret(OPENAI_SLOT) is None
    with pytest.raises(ValueError, match="cleanup is pending"):
        save_env_value("UNRELATED", "must-not-rewrite-leftover")
    load_hermes_dotenv(hermes_home=a, load_external_secrets=False)
    assert OPENAI_SLOT not in os.environ
    assert env_file.read_bytes() == original
    assert load_env_file(b / ".env")[OPENAI_SLOT] == "fixture-other-profile"
    assert OPENAI_SLOT not in load_env_file(env_file)
