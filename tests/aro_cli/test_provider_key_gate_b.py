"""Gate B tests: Python migration entrypoint and protected-vault readiness/catalog wiring."""

from __future__ import annotations

import json
import os
from pathlib import Path
from types import SimpleNamespace

import pytest

from aro_cli import provider_key_migrate_entry
from aro_cli.provider_key_legacy_policy import OPENAI_SLOT, revoke_openai_legacy_slot
from aro_cli.provider_key_migration import retire_legacy_openai_slot_exclusive
from aro_cli.provider_key_transition_preflight import TransitionPreflightBlocked
from tui_gateway.protected_openai import has_protected_openai_key


def _make_home(tmp_path: Path, name: str = "prof") -> Path:
    home = tmp_path / name
    home.mkdir()
    return home


def test_migrate_entry_migrates_and_prunes_auth_pool(tmp_path: Path, monkeypatch):
    home = _make_home(tmp_path, "legacy")
    env_file = home / ".env"
    env_file.write_bytes(b"\xef\xbb\xbf# keep\r\nOTHER=1\r\nOPENAI_API_KEY=\"sk-gateb-1\"\r\n")
    auth_file = home / "auth.json"
    auth_file.write_text(
        json.dumps(
            {
                "active_provider": "openai-codex",
                "credential_pool": {
                    "openai-api": [
                        {"source": "env:OPENAI_API_KEY", "api_key": "sk-gateb-1"},
                        {"source": "manual", "api_key": "keep-other"},
                    ]
                },
            }
        ),
        encoding="utf-8",
    )

    seen_offers: list[dict] = []

    def _fake_exchange(line: str) -> str:
        payload = json.loads(line)
        seen_offers.append(payload)
        return json.dumps({"jsonrpc": "2.0", "id": payload["id"], "result": ["OPENAI_API_KEY"]})

    monkeypatch.setattr(provider_key_migrate_entry, "_stdio_exchange", _fake_exchange)
    monkeypatch.setattr(provider_key_migrate_entry, "_expand_trusted_electron_pids", lambda t, **k: [])

    # Bypass live machine-wide unrelated processes in unit fixture while testing full lock & commit flow.
    import aro_cli.provider_key_transition_preflight as preflight_mod

    monkeypatch.setattr(preflight_mod, "_default_process_iter", lambda: [])

    rc = provider_key_migrate_entry.main(["--profile-home", str(home), "--mode", "migrate"])
    assert rc == 0
    assert len(seen_offers) == 1
    assert seen_offers[0]["params"] == [["OPENAI_API_KEY", "sk-gateb-1"]]
    assert env_file.read_bytes() == b"\xef\xbb\xbf# keep\r\nOTHER=1\r\n"
    assert (home / ".aro-openai-key-managed").is_file()

    pool = json.loads(auth_file.read_text(encoding="utf-8"))["credential_pool"]["openai-api"]
    assert pool == [{"source": "manual", "api_key": "keep-other"}]


def test_retire_exclusive_removes_legacy_env_and_marks_managed(tmp_path: Path, monkeypatch):
    home = _make_home(tmp_path, "retire")
    env_file = home / ".env"
    env_file.write_text("KEEP=yes\nOPENAI_API_KEY=sk-old\n", encoding="utf-8")

    import aro_cli.provider_key_transition_preflight as preflight_mod

    monkeypatch.setattr(preflight_mod, "_default_process_iter", lambda: [])

    assert retire_legacy_openai_slot_exclusive(home) is True
    assert env_file.read_text(encoding="utf-8") == "KEEP=yes\n"
    assert (home / ".aro-openai-key-managed").is_file()


def test_migrate_entry_fails_closed_on_preflight_block(tmp_path: Path, monkeypatch, capsys):
    home = _make_home(tmp_path, "blocked")
    env_file = home / ".env"
    env_file.write_text("OPENAI_API_KEY=sk-stay\n", encoding="utf-8")

    def _raise_blocked(*args, **kwargs):
        raise TransitionPreflightBlocked("legacy_unleased_worker", "Legacy worker blocks migration.")

    monkeypatch.setattr("aro_cli.provider_key_migration.migrate_legacy_provider_keys_exclusive", _raise_blocked)
    monkeypatch.setattr(provider_key_migrate_entry, "_expand_trusted_electron_pids", lambda t, **k: [])

    rc = provider_key_migrate_entry.main(["--profile-home", str(home), "--mode", "migrate"])
    assert rc == 2
    err = capsys.readouterr().err
    assert "legacy_unleased_worker" in err
    assert "sk-stay" not in err
    assert env_file.read_text(encoding="utf-8") == "OPENAI_API_KEY=sk-stay\n"


def test_protected_pipe_updates_readiness_catalog_and_env_status(tmp_path: Path, monkeypatch):
    from aro_cli import main as cli_main
    from aro_cli import model_switch_providers
    from aro_cli.web_routers import config_env

    home = _make_home(tmp_path, "vault-home")
    revoke_openai_legacy_slot(home)
    (home / "config.yaml").write_text("model: default\n", encoding="utf-8")
    (home / ".env").write_text("UNRELATED=1\n", encoding="utf-8")

    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("HERMES_HOME", str(home))
    monkeypatch.delenv(OPENAI_SLOT, raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    fake_pipe = SimpleNamespace(
        request=lambda slot, active_home: "sk-protected-only"
        if slot == "OPENAI_API_KEY" and Path(active_home).resolve() == home.resolve()
        else None
    )
    monkeypatch.setattr("tui_gateway.provider_key_pipe.current_provider_key_pipe", lambda: fake_pipe)

    assert has_protected_openai_key() is True
    assert cli_main._has_any_provider_configured(strict_profile_scope=True) is True
    assert model_switch_providers._has_builtin_env_or_vault(["OPENAI_API_KEY"], lambda _ev: None) is True

    rows = config_env._get_env_vars_sync(None)
    openai_row = rows["OPENAI_API_KEY"]
    assert openai_row["is_set"] is True
    assert openai_row["vault_managed"] is True
    assert openai_row["redacted_value"] is None
    assert "sk-protected-only" not in json.dumps(openai_row)
