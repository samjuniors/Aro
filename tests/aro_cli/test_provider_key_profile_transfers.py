"""Profile transfers must not carry vault ownership or revive a retired slot."""

import io
from argparse import Namespace
from pathlib import Path
import os
import shutil
import tarfile
import zipfile

import pytest

from aro_cli.backup import create_quick_snapshot, restore_quick_snapshot, run_backup, run_import
from aro_cli.profile_channels import strip_channel_env_file
from aro_cli.profiles import backfill_profile_envs, create_profile, export_profile, import_profile

_MARKER = ".aro-openai-key-managed"
_DOTENV = b"\xef\xbb\xbf# unchanged\r\nexport OPENAI_API_KEY=synthetic-retired\nOTHER_SETTING=keep\r\n"


@pytest.fixture
def profile_root(tmp_path, monkeypatch):
    root = tmp_path / ".hermes"
    root.mkdir()
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("HERMES_HOME", str(root))
    return root


def test_profile_copy_keeps_management_local(profile_root, tmp_path, monkeypatch):
    from pm.filesystem import lock_fd

    root = profile_root
    managed = root / "profiles" / "managed"
    unmanaged = root / "profiles" / "ordinary"
    for home in (managed, unmanaged):
        home.mkdir(parents=True)
        (home / "config.yaml").write_text("model: test\n", encoding="utf-8")
    env = managed / ".env"
    env.write_bytes(_DOTENV)
    marker = managed / _MARKER
    marker.write_bytes(b"damaged marker still denies")
    with pytest.raises(ValueError, match="Windows credential vault"):
        create_profile("copy", clone_from="managed", clone_all=True, no_alias=True)
    with pytest.raises(ValueError, match="Windows credential vault"):
        export_profile("managed", str(tmp_path / "managed.tar.gz"))
    assert not (managed.parent / "copy").exists()
    assert env.read_bytes() == _DOTENV
    assert marker.read_bytes() == b"damaged marker still denies"

    copy_tree = shutil.copytree

    def copy_during_transition_check(src, dst, *args, **kwargs):
        if Path(src) == unmanaged:
            fd = os.open(unmanaged / ".env.write.lock", os.O_RDWR)
            try:
                assert not lock_fd(fd, wait=False), "migration could start mid-export"
            finally:
                os.close(fd)
        return copy_tree(src, dst, *args, **kwargs)

    with monkeypatch.context() as export_context:
        export_context.setattr(shutil, "copytree", copy_during_transition_check)
        portable = export_profile("ordinary", str(tmp_path / "ordinary.tar.gz"))
    restored = import_profile(str(portable), name="fresh")
    assert (restored / "config.yaml").is_file()
    assert not (restored / _MARKER).exists()
    assert not restored.samefile(unmanaged)
    foreign = tmp_path / "foreign.tar.gz"
    with tarfile.open(foreign, "w:gz") as archive:
        for name, data in {
            "foreign/config.yaml": b"model: test\n",
            "foreign/.ARO-OPENAI-KEY-MANAGED": b"foreign ownership",
            "foreign/provider-keys-v1/key.dpapi": b"foreign ciphertext",
        }.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))
    with pytest.raises(ValueError, match="local provider vault state"):
        import_profile(str(foreign), name="rejected")
    assert not (managed.parent / "rejected").exists()


def test_backup_restore_rollback_and_replacement_refuse_a_managed_home(profile_root, tmp_path, capsys):
    root = profile_root
    original_config = b"model: original\n"
    (root / "config.yaml").write_bytes(original_config)
    (root / ".env").write_bytes(_DOTENV)
    output = tmp_path / "unmanaged.zip"
    assert run_backup(Namespace(output=str(output)))
    snap = create_quick_snapshot(hermes_home=root)
    assert snap

    managed = root / "profiles" / "managed"
    managed.mkdir(parents=True)
    (managed / "config.yaml").write_bytes(original_config)
    marker = managed / _MARKER
    marker.write_bytes(b"local ownership")
    env = managed / ".env"
    unrelated = b"\xef\xbb\xbf# kept\r\nTELEGRAM_BOT_TOKEN=synthetic\nOTHER_SETTING=keep\r\n"
    env.write_bytes(unrelated)
    assert not run_backup(Namespace(output=str(tmp_path / "blocked.zip")))
    assert not (tmp_path / "blocked.zip").exists()
    assert run_import(Namespace(zipfile=str(output), force=True)) == 1
    assert "Windows credential vault" in capsys.readouterr().out
    assert not restore_quick_snapshot(snap, hermes_home=root)
    assert create_quick_snapshot(hermes_home=managed) is None
    with pytest.raises(ValueError, match="Windows credential vault"):
        create_profile("managed", no_alias=True)
    from aro_cli.agent_import import import_agent_command
    from aro_cli.profile_distribution import DistributionError, install_distribution
    from hermes_constants import set_hermes_home_override, reset_hermes_home_override

    dist = tmp_path / "distribution"
    dist.mkdir()
    (dist / "distribution.yaml").write_bytes(b"name: managed\n")
    (dist / "config.yaml").write_bytes(b"model: replacement\n")
    with pytest.raises(DistributionError, match="Windows credential vault"):
        install_distribution(str(dist), force=True, create_alias=False)

    token = set_hermes_home_override(managed)
    try:
        import_agent_command(Namespace(sync=True))
        assert "Windows credential vault" in capsys.readouterr().out
    finally:
        reset_hermes_home_override(token)

    assert marker.read_bytes() == b"local ownership"
    assert (managed / "config.yaml").read_bytes() == original_config

    assert strip_channel_env_file(env) == {"telegram": ["TELEGRAM_BOT_TOKEN"]}
    assert env.read_bytes() == unrelated.replace(b"TELEGRAM_BOT_TOKEN=synthetic\n", b"")
    from plugins.memory.mem0._setup import _write_env as write_mem0_env
    from plugins.memory.openviking import _write_env_vars as write_openviking_env

    for writer, key in ((write_mem0_env, "MEM0_API_KEY"), (write_openviking_env, "OPENVIKING_API_KEY")):
        before = env.read_bytes()
        with pytest.raises(ValueError, match="Windows credential vault"):
            writer(env, {"openai_api_key": "synthetic-retired"})
        assert env.read_bytes() == before
        writer(env, {key: "synthetic-unrelated"})
        assert env.read_bytes() == before + f"{key}=synthetic-unrelated\r\n".encode()
    env.unlink()
    assert "managed" not in backfill_profile_envs(quiet=True)
    assert not env.exists()

    # The same live entry points still work for an unrelated fresh profile; foreign
    # runtime state in a full ZIP is not published, but ordinary data is retained.
    fresh = tmp_path / "fresh"
    external = tmp_path / "external-profile"
    external.mkdir()
    (external / _MARKER).write_bytes(b"external local ownership")
    portable = tmp_path / "portable.zip"
    with zipfile.ZipFile(portable, "w") as archive:
        archive.writestr(".env", b"OTHER_SETTING=restored\r\n")
        archive.writestr(".aro-openai-key-managed", b"foreign ownership")
        archive.writestr("provider-keys-v1/state.dpapi", b"foreign ciphertext")
        archive.writestr("config.yaml", original_config)
    original = root / ".env"
    assert original.read_bytes() == _DOTENV

    token = set_hermes_home_override(fresh)
    try:
        assert run_import(Namespace(zipfile=str(portable), force=True)) in (0, None)
        assert (fresh / ".env").read_bytes() == b"OTHER_SETTING=restored\r\n"
        assert (fresh / "config.yaml").read_bytes() == original_config
        assert not (fresh / _MARKER).exists()
        assert not (fresh / "provider-keys-v1").exists()
        with zipfile.ZipFile(portable, "w") as archive:
            archive.writestr("_external/external-profile/.env", _DOTENV)
            archive.writestr("config.yaml", original_config)
        assert run_import(Namespace(zipfile=str(portable), force=True)) == 1
        assert not (external / ".env").exists()
    finally:
        reset_hermes_home_override(token)
    assert marker.read_bytes() == b"local ownership"


def test_backfill_does_not_copy_encrypted_keys_from_a_revoked_default(profile_root):
    """A default whose OpenAI slot moved to the Windows vault must not seed a new profile through its
    encrypted ``.env`` copy either: the new profile is not revoked, so nothing would filter the key."""
    (profile_root / _MARKER).write_bytes(b"local ownership")
    (profile_root / ".env").write_bytes(_DOTENV)
    (profile_root / ".env.encrypted").write_bytes(b'{"backend": "synthetic", "entries": {}}')
    fresh = profile_root / "profiles" / "fresh"
    fresh.mkdir(parents=True)
    (fresh / "config.yaml").write_text("model: test\n", encoding="utf-8")

    assert backfill_profile_envs(quiet=True) == ["fresh"]
    assert not (fresh / ".env.encrypted").exists()
    assert b"OPENAI_API_KEY" not in (fresh / ".env").read_bytes()
