"""SEC-01 Gate A closure tests: whole-operation transfer exclusion and diagnostic/lifecycle fencing."""

from __future__ import annotations

from argparse import Namespace
import os
from pathlib import Path
import shutil
import zipfile

import pytest

from aro_cli.agent_import import import_agent_command
from aro_cli.agent_import_sync import sync_imported_agents, update_sync_manifest
from aro_cli.backup import create_quick_snapshot, restore_quick_snapshot, run_backup, run_import
from aro_cli.credential_lifecycle import remove_provider_env_credential, save_provider_env_credential
from aro_cli.profile_distribution import DistributionError, install_distribution, update_distribution
from aro_cli.profile_lease import ProfileLeaseError, exclusive_profile_lease, is_profile_lease_held, release_all_profile_leases
from aro_cli.profiles import create_profile, export_profile
from aro_cli.provider_key_legacy_policy import OPENAI_SLOT, revoke_openai_legacy_slot


@pytest.fixture
def isolated_root(tmp_path: Path, monkeypatch):
    root = tmp_path / ".hermes"
    root.mkdir()
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("HERMES_HOME", str(root))
    yield root
    release_all_profile_leases()


def test_a1_clone_and_export_hold_reader_lease_and_respect_exclusive_transition(isolated_root: Path, tmp_path: Path, monkeypatch):
    src = isolated_root / "profiles" / "ordinary"
    src.mkdir(parents=True)
    (src / "config.yaml").write_text("model: test\n", encoding="utf-8")
    (src / ".env").write_text("OTHER=keep\n", encoding="utf-8")

    # Holding exclusive_profile_lease(src) must block clone and export.
    with exclusive_profile_lease(src):
        with pytest.raises(ProfileLeaseError):
            create_profile("cloned", clone_from="ordinary", no_alias=True)
        with pytest.raises(ProfileLeaseError):
            export_profile("ordinary", str(tmp_path / "blocked.tar.gz"))
    assert not (isolated_root / "profiles" / "cloned").exists()
    assert not (tmp_path / "blocked.tar.gz").exists()

    # During export_profile copytree, exclusive_profile_lease(src) must be blocked by the held reader lease.
    copy_tree = shutil.copytree

    def _assert_exclusive_blocked(src_dir, dst_dir, *args, **kwargs):
        if Path(src_dir) == src:
            with pytest.raises(ProfileLeaseError):
                with exclusive_profile_lease(src):
                    pass
        return copy_tree(src_dir, dst_dir, *args, **kwargs)

    with monkeypatch.context() as ctx:
        ctx.setattr(shutil, "copytree", _assert_exclusive_blocked)
        archive = export_profile("ordinary", str(tmp_path / "ordinary.tar.gz"))
    assert archive.is_file()
    assert is_profile_lease_held(src) is False


def test_a1_backup_import_snapshot_distribution_and_agent_import_exclude_concurrent_transition(
    isolated_root: Path, tmp_path: Path, capsys
):
    child = isolated_root / "profiles" / "beta"
    child.mkdir(parents=True)
    (isolated_root / "config.yaml").write_text("model: root\n", encoding="utf-8")
    (child / "config.yaml").write_text("model: beta\n", encoding="utf-8")

    # Create a valid backup zip and quick snapshot first while uncontested.
    zip_out = tmp_path / "ok.zip"
    assert run_backup(Namespace(output=str(zip_out))) is True
    snap_id = create_quick_snapshot(label="pre", hermes_home=isolated_root)
    assert snap_id

    # While an exclusive transition lease is held on a named child profile, root backup/import refuse cleanly.
    with exclusive_profile_lease(child):
        assert run_backup(Namespace(output=str(tmp_path / "contested.zip"))) is False
        assert not (tmp_path / "contested.zip").exists()
        assert run_import(Namespace(zipfile=str(zip_out), force=True)) == 1

    # While an exclusive transition lease is held on isolated_root, quick snapshot/restore and agent import refuse.
    claude_src = tmp_path / ".claude"
    claude_src.mkdir()
    (claude_src / "CLAUDE.md").write_text("# test\n", encoding="utf-8")
    with exclusive_profile_lease(isolated_root):
        assert create_quick_snapshot(label="blocked", hermes_home=isolated_root) is None
        assert restore_quick_snapshot(snap_id, hermes_home=isolated_root) is False
        import_agent_command(Namespace(agent="claude-code", source=str(claude_src), overwrite=False, dry_run=True, yes=True, sync=False))
        assert "exclusive transition lease" in capsys.readouterr().out.lower()
        update_sync_manifest("claude-code", claude_src, isolated_root, False, {"items": []})
        sync_imported_agents(Namespace(dry_run=True))
        assert "exclusive transition lease" in capsys.readouterr().out.lower()

    # Distribution install/update fail with DistributionError while exclusive transition lease is held.
    dist_src = tmp_path / "dist"
    dist_src.mkdir()
    (dist_src / "distribution.yaml").write_text("name: distprof\nsource: local\n", encoding="utf-8")
    (dist_src / "config.yaml").write_text("model: dist\n", encoding="utf-8")
    dist_target = isolated_root / "profiles" / "distprof"
    dist_target.mkdir(parents=True)
    with exclusive_profile_lease(dist_target):
        with pytest.raises(DistributionError, match="exclusive transition lease"):
            install_distribution(str(dist_src), name="distprof", force=True, create_alias=False)
        (dist_target / "distribution.yaml").write_text(f"name: distprof\nsource: {dist_src}\n", encoding="utf-8")
        with pytest.raises(DistributionError, match="exclusive transition lease"):
            update_distribution("distprof")


def test_a2_a3_diagnostics_and_lifecycle_fence_retired_openai_slot(isolated_root: Path, monkeypatch):
    import aro_cli.doctor_config as doctor_config
    import aro_cli.doctor_live as doctor_live
    import aro_cli.dump as dump_mod
    import aro_cli.status as status_mod

    revoke_openai_legacy_slot(isolated_root)
    (isolated_root / "config.yaml").write_text("model:\n  provider: openrouter\ntts:\n  provider: openai\n", encoding="utf-8")
    (isolated_root / ".env").write_text("OTHER_VAR=ok\n", encoding="utf-8")
    secret_sentinel = "sk-synthetic-never-expose-or-probe"
    monkeypatch.setenv(OPENAI_SLOT, secret_sentinel)
    monkeypatch.setenv("OPENAI_BASE_URL", "https://custom.invalid/v1")
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    # 1. dump: acquires reader lease on run_dump and never reveals/reads retired OPENAI_API_KEY.
    events: list[bool] = []
    monkeypatch.setattr(
        dump_mod,
        "load_hermes_dotenv",
        lambda *, hermes_home, project_env=None: events.append(is_profile_lease_held(hermes_home)) or [],
    )
    dump_lines = "\n".join(dump_mod._api_key_lines(show_keys=True))
    assert secret_sentinel not in dump_lines
    assert "openai               managed (Windows vault)" in dump_lines
    dump_mod.run_dump(Namespace(show_keys=True))
    assert events == [True]

    # 2. doctor_live: never fires an HTTP GET for OpenAI TTS/STT when vault-managed.
    monkeypatch.setattr(
        doctor_live,
        "_http_get",
        lambda *a, **k: (_ for _ in ()).throw(AssertionError("HTTP probe must not run for managed OpenAI")),
    )
    probe_res = doctor_live._probe_audio("tts", {"tts": {"provider": "openai"}}, 1.0)
    assert probe_res.status == "skip"
    assert "Windows vault" in probe_res.detail

    # 3. doctor_config: OpenRouter does not fall back to retired OPENAI_API_KEY.
    assert doctor_config._provider_has_credentials("openrouter") is False
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-explicit-ok")
    assert doctor_config._provider_has_credentials("openrouter") is True

    # 4. status: managed OpenRouter is not relabeled "custom" via ambient OPENAI_BASE_URL.
    monkeypatch.setattr(status_mod, "resolve_requested_provider", lambda: "openrouter")
    monkeypatch.setattr(status_mod, "resolve_provider", lambda req: "openrouter")
    assert status_mod._effective_provider_label() != status_mod.provider_label("custom")

    # 5. credential_lifecycle: refuses save and remove for retired OPENAI_API_KEY.
    with pytest.raises(ValueError, match="Windows credential vault"):
        save_provider_env_credential(OPENAI_SLOT, "sk-must-not-write")
    with pytest.raises(ValueError, match="Windows credential vault"):
        remove_provider_env_credential(OPENAI_SLOT)
    assert (isolated_root / ".env").read_text(encoding="utf-8") == "OTHER_VAR=ok\n"
