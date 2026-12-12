"""Encrypted provider-key storage (agent/env_vault.py) and the .env migration around it.

A reversible fake backend stands in for Windows DPAPI on every platform; the real DPAPI round trip
runs only on Windows (``test_dpapi_round_trip``).
"""

from __future__ import annotations

import base64
import json
import os
import sys
from pathlib import Path

import pytest

from agent import env_vault
from agent.secret_scope import invalidate_env_file_cache, load_env_file, load_env_file_raw

FAKE_KEY = "sk-test-not-a-real-key-0001"


class _FakeBackend:
    """Reversible stand-in for DPAPI: ciphertext never contains the plaintext."""

    name = "dpapi"

    def __init__(self) -> None:
        self.fail_protect = False

    def protect(self, data: bytes) -> bytes:
        if self.fail_protect:
            raise env_vault.VaultError("simulated keychain failure")
        return b"ENC:" + bytes(b ^ 0x5A for b in data)

    def unprotect(self, blob: bytes) -> bytes:
        if not blob.startswith(b"ENC:"):
            raise env_vault.VaultError("not ours")
        return bytes(b ^ 0x5A for b in blob[4:])


@pytest.fixture
def backend(monkeypatch):
    fake = _FakeBackend()
    env_vault.set_backend_for_tests(fake)
    monkeypatch.delenv(env_vault.STORAGE_MODE_ENV, raising=False)
    invalidate_env_file_cache()
    yield fake
    env_vault.set_backend_for_tests()
    invalidate_env_file_cache()


@pytest.fixture
def home(tmp_path):
    h = tmp_path / "home"
    h.mkdir()
    return h


def _write_env(home: Path, text: str) -> Path:
    path = home / ".env"
    path.write_text(text, encoding="utf-8")
    invalidate_env_file_cache()
    return path


# --- classification ---------------------------------------------------------------------------


@pytest.mark.parametrize("name", ["OPENAI_API_KEY", "OPENROUTER_API_KEY", "HERMES_CUSTOM_LOCAL_API_KEY",
                                  "ANTHROPIC_TOKEN", "GH_TOKEN", "FAL_KEY"])
def test_provider_keys_are_vault_secrets(name):
    assert env_vault.is_vault_secret_name(name)


@pytest.mark.parametrize("name", ["TELEGRAM_BOT_TOKEN", "TERMINAL_SSH_KEY", "TERMINAL_ENV",
                                  "HERMES_DASHBOARD_SESSION_TOKEN", "1BAD_API_KEY", ""])
def test_other_names_stay_in_env(name):
    assert not env_vault.is_vault_secret_name(name)


@pytest.mark.parametrize("value", ["", "   ", "${OTHER_KEY}", "prefix-$HOME", "__BITWARDEN_MANAGED__"])
def test_values_that_must_stay_in_env(value):
    assert not env_vault.is_vault_eligible("OPENAI_API_KEY", value)


# --- storage ----------------------------------------------------------------------------------


def test_put_and_read_round_trip_never_writes_plaintext(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
    raw = env_vault.vault_path(home).read_text(encoding="utf-8")
    assert FAKE_KEY not in raw
    doc = json.loads(raw)
    assert doc["backend"] == "dpapi" and set(doc["entries"]) == {"OPENAI_API_KEY"}
    assert env_vault.read_vault(home) == {"OPENAI_API_KEY": FAKE_KEY}
    assert env_vault.vault_names(home) == {"OPENAI_API_KEY"}


@pytest.mark.skipif(os.name == "nt", reason="POSIX permission bits")
def test_vault_file_is_owner_only(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
    assert (env_vault.vault_path(home).stat().st_mode & 0o777) == 0o600


def test_put_without_backend_raises_and_writes_nothing(home):
    env_vault.set_backend_for_tests(None)
    try:
        with pytest.raises(env_vault.VaultError):
            env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
        assert not env_vault.vault_path(home).exists()
    finally:
        env_vault.set_backend_for_tests()


def test_remove_deletes_empty_vault(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY, "EXA_API_KEY": "exa-test"})
    assert env_vault.remove_names(home, ["OPENAI_API_KEY"]) == {"OPENAI_API_KEY"}
    assert env_vault.read_vault(home) == {"EXA_API_KEY": "exa-test"}
    env_vault.remove_names(home, ["EXA_API_KEY"])
    assert not env_vault.vault_path(home).exists()


def test_undecryptable_entry_is_skipped_not_fatal(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
    doc = json.loads(env_vault.vault_path(home).read_text(encoding="utf-8"))
    doc["entries"]["EXA_API_KEY"] = base64.b64encode(b"garbage").decode()
    env_vault.vault_path(home).write_text(json.dumps(doc), encoding="utf-8")
    env_vault.clear_cache()
    assert env_vault.read_vault(home) == {"OPENAI_API_KEY": FAKE_KEY}


def test_corrupt_vault_is_moved_aside_on_write(backend, home):
    env_vault.vault_path(home).write_text("{not json", encoding="utf-8")
    assert env_vault.read_vault(home) == {}
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
    assert env_vault.read_vault(home) == {"OPENAI_API_KEY": FAKE_KEY}
    assert any(p.name.startswith(".env.encrypted.corrupt-") for p in home.iterdir())


def test_vault_from_other_system_reads_empty(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
    env_vault.set_backend_for_tests(None)  # e.g. the file was copied to a Mac
    assert env_vault.read_vault(home) == {}
    assert env_vault.vault_names(home) == {"OPENAI_API_KEY"}


# --- readers see vault keys as if they were in .env ------------------------------------------


def test_load_env_file_merges_vault_under_file(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": "from-vault", "EXA_API_KEY": "exa-vault"})
    env_path = _write_env(home, "OPENAI_API_KEY=hand-edit\nTERMINAL_ENV=local\n")
    merged = load_env_file(env_path)
    assert merged == {"OPENAI_API_KEY": "hand-edit", "EXA_API_KEY": "exa-vault", "TERMINAL_ENV": "local"}
    assert load_env_file_raw(env_path) == {"OPENAI_API_KEY": "hand-edit", "TERMINAL_ENV": "local"}


def test_load_env_file_vault_only(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
    assert load_env_file(home / ".env") == {"OPENAI_API_KEY": FAKE_KEY}


def test_non_dotenv_files_never_merge_vault(backend, home):
    env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
    op_env = home / ".op.env"
    op_env.write_text("OP_SERVICE_ACCOUNT_TOKEN=x\n", encoding="utf-8")
    assert load_env_file(op_env) == {"OP_SERVICE_ACCOUNT_TOKEN": "x"}


# --- real DPAPI ---------------------------------------------------------------------------------


@pytest.mark.skipif(sys.platform != "win32", reason="Windows DPAPI only")
def test_dpapi_round_trip(home):
    env_vault.set_backend_for_tests()  # platform default
    try:
        backend = env_vault.get_backend()
        assert backend is not None and backend.name == "dpapi"
        blob = backend.protect(FAKE_KEY.encode())
        assert FAKE_KEY.encode() not in blob
        assert backend.unprotect(blob).decode() == FAKE_KEY
        env_vault.put_values(home, {"OPENAI_API_KEY": FAKE_KEY})
        env_vault.clear_cache()
        assert env_vault.read_vault(home) == {"OPENAI_API_KEY": FAKE_KEY}
    finally:
        env_vault.set_backend_for_tests()
