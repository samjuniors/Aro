"""Moving provider keys from .env into encrypted storage, and back (opt-out).

Contract checked here:
  - no key is lost: the encrypted copy is written and verified before the .env line goes;
  - no key stays in plaintext after a successful move;
  - everything else in .env (settings, comments, channel tokens, ``${VAR}`` lines) is untouched;
  - when encryption is unavailable or fails, keys stay in .env and saving still works;
  - ``ARO_SECRET_STORAGE=plaintext`` moves keys back into .env.
"""

from __future__ import annotations

import os

import pytest

import aro_cli.env_loader as env_loader
from agent import env_vault
from agent.secret_scope import invalidate_env_file_cache, load_env_file_raw
from aro_cli import config as cfg

KEY_A = "sk-test-not-a-real-key-aaaa"
KEY_B = "or-test-not-a-real-key-bbbb"


class _FakeBackend:
    name = "dpapi"

    def __init__(self) -> None:
        self.fail_protect = False

    def protect(self, data: bytes) -> bytes:
        if self.fail_protect:
            raise env_vault.VaultError("simulated keychain failure")
        return b"ENC:" + bytes(b ^ 0x5A for b in data)

    def unprotect(self, blob: bytes) -> bytes:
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
def home(tmp_path, monkeypatch):
    h = tmp_path / "aro-home"
    h.mkdir()
    monkeypatch.setenv("HERMES_HOME", str(h))
    monkeypatch.setattr(cfg, "is_managed", lambda: False)
    for name in ("OPENAI_API_KEY", "OPENROUTER_API_KEY", "EXA_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    return h


ENV_TEXT = (
    "# my settings\n"
    "OPENAI_API_KEY=" + KEY_A + "\n"
    "export OPENROUTER_API_KEY=\"" + KEY_B + "\"\n"
    "TERMINAL_ENV=local\n"
    "TELEGRAM_BOT_TOKEN=123:abc\n"
    "EXA_API_KEY=${OPENAI_API_KEY}\n"
    "ANTHROPIC_API_KEY=\n"
)


def _env(home):
    return (home / ".env").read_text(encoding="utf-8")


def test_migration_moves_only_provider_keys(backend, home):
    (home / ".env").write_text(ENV_TEXT, encoding="utf-8")
    result = cfg.migrate_env_secrets_to_vault(home)

    assert result["migrated"] == ["OPENAI_API_KEY", "OPENROUTER_API_KEY"]
    text = _env(home)
    assert KEY_A not in text and KEY_B not in text
    for kept in ("# my settings", "TERMINAL_ENV=local", "TELEGRAM_BOT_TOKEN=123:abc",
                 "EXA_API_KEY=${OPENAI_API_KEY}", "ANTHROPIC_API_KEY="):
        assert kept in text
    assert text.splitlines()[0] == cfg._ENV_VAULT_NOTE
    assert env_vault.read_vault(home) == {"OPENAI_API_KEY": KEY_A, "OPENROUTER_API_KEY": KEY_B}
    assert KEY_A not in env_vault.vault_path(home).read_text(encoding="utf-8")


def test_migration_is_idempotent(backend, home):
    (home / ".env").write_text(ENV_TEXT, encoding="utf-8")
    cfg.migrate_env_secrets_to_vault(home)
    first = _env(home)
    assert cfg.migrate_env_secrets_to_vault(home)["migrated"] == []
    assert _env(home) == first
    assert first.count(cfg._ENV_VAULT_NOTE) == 1


def test_hand_added_key_wins_then_moves(backend, home):
    (home / ".env").write_text("OPENAI_API_KEY=" + KEY_A + "\n", encoding="utf-8")
    cfg.migrate_env_secrets_to_vault(home)
    with open(home / ".env", "a", encoding="utf-8") as f:
        f.write("OPENAI_API_KEY=sk-test-rotated\n")
    invalidate_env_file_cache()
    assert cfg.load_env()["OPENAI_API_KEY"] == "sk-test-rotated"  # .env beats the vault
    cfg.migrate_env_secrets_to_vault(home)
    assert env_vault.read_vault(home)["OPENAI_API_KEY"] == "sk-test-rotated"
    assert "sk-test-rotated" not in _env(home)


def test_failed_encryption_leaves_env_untouched(backend, home):
    (home / ".env").write_text(ENV_TEXT, encoding="utf-8")
    backend.fail_protect = True
    with pytest.raises(env_vault.VaultError):
        cfg.migrate_env_secrets_to_vault(home)
    assert _env(home) == ENV_TEXT
    assert not env_vault.vault_path(home).exists()


def test_crash_between_vault_write_and_env_rewrite_loses_nothing(backend, home, monkeypatch):
    (home / ".env").write_text(ENV_TEXT, encoding="utf-8")

    def boom(*_a, **_k):
        raise OSError("simulated crash before .env rewrite")

    monkeypatch.setattr(cfg, "_write_env_lines", boom)
    with pytest.raises(OSError):
        cfg.migrate_env_secrets_to_vault(home)
    invalidate_env_file_cache()
    assert cfg.load_env()["OPENAI_API_KEY"] == KEY_A  # both copies agree
    monkeypatch.undo()
    monkeypatch.setenv("HERMES_HOME", str(home))
    monkeypatch.setattr(cfg, "is_managed", lambda: False)
    assert cfg.migrate_env_secrets_to_vault(home)["migrated"] == ["OPENAI_API_KEY", "OPENROUTER_API_KEY"]
    assert KEY_A not in _env(home)


def test_no_backend_keeps_keys_in_env(home):
    env_vault.set_backend_for_tests(None)
    try:
        (home / ".env").write_text(ENV_TEXT, encoding="utf-8")
        assert cfg.sync_env_vault(home) == {"skipped": "no encrypted storage on this system"}
        assert _env(home) == ENV_TEXT
        cfg.save_env_value("EXA_API_KEY", "exa-test")
        assert "EXA_API_KEY=exa-test" in _env(home)
    finally:
        env_vault.set_backend_for_tests()


def test_managed_install_never_rewrites(backend, home, monkeypatch):
    monkeypatch.setattr(cfg, "is_managed", lambda: True)
    (home / ".env").write_text(ENV_TEXT, encoding="utf-8")
    assert cfg.sync_env_vault(home) == {"skipped": "managed install"}
    assert _env(home) == ENV_TEXT


# --- writers ---------------------------------------------------------------------------------


def test_save_env_value_stores_provider_key_encrypted(backend, home):
    (home / ".env").write_text("OPENAI_API_KEY=old\nTERMINAL_ENV=local\n", encoding="utf-8")
    cfg.save_env_value("OPENAI_API_KEY", KEY_A)
    assert "OPENAI_API_KEY" not in _env(home)
    assert "TERMINAL_ENV=local" in _env(home)
    assert env_vault.read_vault(home) == {"OPENAI_API_KEY": KEY_A}
    assert cfg.load_env()["OPENAI_API_KEY"] == KEY_A
    assert os.environ["OPENAI_API_KEY"] == KEY_A


def test_save_env_value_falls_back_to_env_when_encryption_fails(backend, home):
    backend.fail_protect = True
    cfg.save_env_value("OPENAI_API_KEY", KEY_A)
    assert f"OPENAI_API_KEY={KEY_A}" in _env(home)
    assert cfg.load_env()["OPENAI_API_KEY"] == KEY_A


def test_save_non_secret_goes_to_env(backend, home):
    cfg.save_env_value("TERMINAL_ENV", "docker")
    assert "TERMINAL_ENV=docker" in _env(home)
    assert not env_vault.vault_path(home).exists()


def test_clearing_a_slot_drops_the_encrypted_copy(backend, home):
    cfg.save_env_value("ANTHROPIC_API_KEY", KEY_A)
    cfg.save_env_value("ANTHROPIC_API_KEY", "")
    assert "ANTHROPIC_API_KEY=" in _env(home)
    assert "ANTHROPIC_API_KEY" not in env_vault.vault_names(home)
    assert cfg.load_env()["ANTHROPIC_API_KEY"] == ""


def test_remove_env_value_removes_from_vault(backend, home):
    cfg.save_env_value("OPENAI_API_KEY", KEY_A)
    assert cfg.remove_env_value("OPENAI_API_KEY") is True
    assert "OPENAI_API_KEY" not in cfg.load_env()
    assert "OPENAI_API_KEY" not in os.environ
    assert cfg.remove_env_value("OPENAI_API_KEY") is False


# --- opt-out -----------------------------------------------------------------------------------


def test_plaintext_mode_restores_keys_to_env(backend, home, monkeypatch):
    (home / ".env").write_text(ENV_TEXT, encoding="utf-8")
    cfg.migrate_env_secrets_to_vault(home)
    monkeypatch.setenv(env_vault.STORAGE_MODE_ENV, "plaintext")
    result = cfg.sync_env_vault(home)
    assert result["restored"] == ["OPENAI_API_KEY", "OPENROUTER_API_KEY"]
    raw = load_env_file_raw(home / ".env")
    assert raw["OPENAI_API_KEY"] == KEY_A and raw["OPENROUTER_API_KEY"] == KEY_B
    assert cfg._ENV_VAULT_NOTE not in _env(home)
    assert not env_vault.vault_path(home).exists()
    cfg.save_env_value("EXA_API_KEY", "exa-test")  # plaintext mode writes .env
    assert "EXA_API_KEY=exa-test" in _env(home)


def test_plaintext_mode_keeps_undecryptable_keys_in_vault(backend, home, monkeypatch):
    env_vault.put_values(home, {"OPENAI_API_KEY": KEY_A})
    env_vault.set_backend_for_tests(None)
    monkeypatch.setenv(env_vault.STORAGE_MODE_ENV, "plaintext")
    result = cfg.sync_env_vault(home)
    assert result == {"restored": [], "unreadable": ["OPENAI_API_KEY"]}
    assert env_vault.vault_path(home).exists()


# --- process startup (os.environ) ---------------------------------------------------------------


def test_load_hermes_dotenv_migrates_and_publishes(backend, home, monkeypatch):
    (home / ".env").write_text(ENV_TEXT, encoding="utf-8")
    monkeypatch.setattr(env_loader, "_VAULT_MIGRATED_HOMES", set())
    monkeypatch.delenv("EXA_API_KEY", raising=False)
    env_loader.load_hermes_dotenv(hermes_home=home, load_external_secrets=False)
    # The updater path (load_external_secrets=False) never rewrites; the vault is still read.
    assert KEY_A in _env(home)
    env_loader.load_hermes_dotenv(hermes_home=home)
    assert KEY_A not in _env(home)
    assert os.environ["OPENAI_API_KEY"] == KEY_A
    assert os.environ["OPENROUTER_API_KEY"] == KEY_B
    assert os.environ["EXA_API_KEY"] == KEY_A  # ${OPENAI_API_KEY} still resolves to the stored key
    assert "OPENAI_API_KEY" in env_loader.launch_dotenv_keys()


def test_vault_only_home_still_loads(backend, home, monkeypatch):
    env_vault.put_values(home, {"OPENAI_API_KEY": KEY_A})
    monkeypatch.setattr(env_loader, "_VAULT_MIGRATED_HOMES", set())
    env_loader.load_hermes_dotenv(hermes_home=home)
    assert os.environ["OPENAI_API_KEY"] == KEY_A
