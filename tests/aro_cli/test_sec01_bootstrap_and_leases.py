"""SEC-01 ADR-0031 regression gates: deferred import-time dotenv, Stage 1 bootstrap,
OS per-stable-profile leases, multiplex lease ordering, and direct-reader fencing."""

from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys
import textwrap
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from aro_cli.profile_lease import (
    ProfileLeaseError,
    acquire_profile_reader_lease,
    acquire_profile_reader_leases,
    canonical_profile_identity,
    ensure_profile_lease_and_dotenv,
    exclusive_profile_lease,
    is_profile_lease_held,
    release_all_profile_leases,
    release_profile_reader_lease,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize(
    "module_name",
    [
        "aro_cli.main",
        "hermes_cli.main",
        "aro_cli.doctor",
        "tui_gateway.server",
        "tui_gateway.entry",
        "gateway.run",
        "run_agent",
        "cli",
        "batch_runner",
        "acp_adapter.entry",
    ],
)
def test_entrypoint_imports_do_not_hydrate_dotenv_or_read_secrets(tmp_path: Path, module_name: str):
    """SEC-01 gate 1: importing entry modules must execute zero dotenv/secret reads at import time."""
    home = tmp_path / "hermes-home"
    home.mkdir()
    (home / ".env").write_text("SEC01_IMPORT_CANARY=must_not_load\nOPENAI_API_KEY=sk-import-leak\n", encoding="utf-8")

    probe = textwrap.dedent(
        """
        import importlib, os, sys
        target_mod = sys.argv[1]
        from aro_cli import env_loader
        from agent import secret_scope

        calls = []
        orig_load = env_loader.load_hermes_dotenv
        orig_load_env_file = secret_scope.load_env_file
        orig_get_secret = secret_scope.get_secret

        def spy_load(*a, **k):
            calls.append(("load_hermes_dotenv", k.get("hermes_home")))
            return orig_load(*a, **k)

        def spy_load_env_file(*a, **k):
            calls.append(("load_env_file", a[0] if a else None))
            return orig_load_env_file(*a, **k)

        def spy_get_secret(*a, **k):
            calls.append(("get_secret", a[0] if a else None))
            return orig_get_secret(*a, **k)

        env_loader.load_hermes_dotenv = spy_load
        secret_scope.load_env_file = spy_load_env_file
        secret_scope.get_secret = spy_get_secret

        try:
            importlib.import_module(target_mod)
        except ModuleNotFoundError as exc:
            # Optional extras (e.g. firecrawl/acp) may be absent in minimal envs.
            raise RuntimeError(f"Unexpected import failure: {exc}") from exc

        assert calls == [], f"{target_mod} triggered secret/dotenv calls on import: {calls}"
        assert os.environ.get("SEC01_IMPORT_CANARY") is None
        """
    )
    env = {
        **os.environ,
        "HOME": str(tmp_path),
        "USERPROFILE": str(tmp_path),
        "HERMES_HOME": str(home),
        "PYTHONPATH": str(REPO_ROOT),
        "PYTHONDONTWRITEBYTECODE": "1",
    }
    env.pop("SEC01_IMPORT_CANARY", None)
    env.pop("OPENAI_API_KEY", None)
    env.pop("HERMES_SEC01_LEASE_PROTO", None)
    proc = subprocess.run(
        [sys.executable, "-c", probe, module_name],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert proc.returncode == 0, f"stderr:\n{proc.stderr}\nstdout:\n{proc.stdout}"


def test_stage1_bootstrap_publishes_protocol_version_without_reading_dotenv(tmp_path: Path):
    home = tmp_path / "home"
    home.mkdir()
    (home / ".env").write_text("SEC01_STAGE1_CANARY=secret\n", encoding="utf-8")
    code = textwrap.dedent(
        """
        import os
        import aro_bootstrap
        assert aro_bootstrap.SEC01_LEASE_PROTOCOL_VERSION == "1"
        assert os.environ.get("SEC01_LEASE_PROTO") == "1"
        assert os.environ.get("SEC01_STAGE1_CANARY") is None
        """
    )
    env = {**os.environ, "HERMES_HOME": str(home), "PYTHONPATH": str(REPO_ROOT)}
    env.pop("SEC01_STAGE1_CANARY", None)
    env.pop("SEC01_LEASE_PROTO", None)
    proc = subprocess.run(
        [sys.executable, "-c", code],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert proc.returncode == 0, proc.stderr


def test_profile_lease_reader_exclusive_contention_across_processes(tmp_path: Path):
    """OS per-stable-profile shared reader leases coexist and block exclusive transition leases."""
    home = tmp_path / "profile-a"
    home.mkdir()
    ident = canonical_profile_identity(home)
    assert ident[0] in ("win32", "posix")

    nonexistent = tmp_path / "missing-profile"
    assert acquire_profile_reader_lease(nonexistent, ensure_dir=False) is False
    assert not nonexistent.exists()

    # Hold a shared reader lease in a child process.
    child_code = textwrap.dedent(
        """
        import sys, time
        from aro_cli.profile_lease import acquire_profile_reader_lease, release_profile_reader_lease
        home = sys.argv[1]
        assert acquire_profile_reader_lease(home) is True
        print("LEASED", flush=True)
        sys.stdin.readline()
        release_profile_reader_lease(home)
        """
    )
    env = {**os.environ, "PYTHONPATH": str(REPO_ROOT)}
    proc = subprocess.Popen(
        [sys.executable, "-c", child_code, str(home)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        env=env,
    )
    try:
        assert proc.stdout.readline().strip() == "LEASED"
        # Another shared reader in THIS process succeeds concurrently.
        assert acquire_profile_reader_lease(home) is True
        assert is_profile_lease_held(home) is True

        # Exclusive lease must fail both while in-process reader holds it and while child holds it.
        with pytest.raises(ProfileLeaseError):
            with exclusive_profile_lease(home):
                pass
        assert release_profile_reader_lease(home) is True
        assert is_profile_lease_held(home) is False
        with pytest.raises(ProfileLeaseError):
            with exclusive_profile_lease(home):
                pass
    finally:
        try:
            proc.stdin.write("release\n")
            proc.stdin.flush()
            proc.wait(timeout=10)
        finally:
            release_all_profile_leases()

    # Once child exited and no readers remain, exclusive lease succeeds and blocks shared readers.
    with exclusive_profile_lease(home):
        exclusive_probe = textwrap.dedent(
            """
            import sys
            from aro_cli.profile_lease import ProfileLeaseError, acquire_profile_reader_lease
            try:
                acquire_profile_reader_lease(sys.argv[1])
            except ProfileLeaseError:
                print("BLOCKED")
            else:
                raise AssertionError("shared reader succeeded under exclusive lease")
            """
        )
        res = subprocess.run(
            [sys.executable, "-c", exclusive_probe, str(home)],
            env=env,
            capture_output=True,
            text=True,
            timeout=15,
        )
        assert res.returncode == 0, res.stderr
        assert res.stdout.strip() == "BLOCKED"


def test_acquire_profile_reader_leases_rolls_back_on_error(tmp_path: Path):
    home_ok = tmp_path / "ok"
    home_ok.mkdir()
    home_ex = tmp_path / "ex"
    home_ex.mkdir()
    try:
        with exclusive_profile_lease(home_ex):
            with pytest.raises(ProfileLeaseError):
                acquire_profile_reader_leases([home_ok, home_ex])
        assert is_profile_lease_held(home_ok) is False
        assert is_profile_lease_held(home_ex) is False
    finally:
        release_all_profile_leases()


def test_ensure_profile_lease_and_dotenv_orders_lease_before_load(tmp_path: Path):
    home = tmp_path / "ordered"
    home.mkdir()
    (home / ".env").write_text("SEC01_ORDER_VAR=ok\n", encoding="utf-8")
    events: list[tuple[str, bool]] = []

    def fake_loader(*, hermes_home, project_env=None):
        events.append(("loader", is_profile_lease_held(hermes_home)))
        return [Path(hermes_home) / ".env"]

    try:
        loaded = ensure_profile_lease_and_dotenv(hermes_home=home, loader=fake_loader)
        assert loaded == [home / ".env"]
        assert events == [("loader", True)]
    finally:
        release_profile_reader_lease(home, force=True)


def test_tui_server_profile_home_acquires_lease_before_activation(tmp_path: Path, monkeypatch):
    import tui_gateway.launch_profile_policy as policy
    import tui_gateway.server as server

    launch_home = tmp_path / "launch"
    secondary_home = tmp_path / "profiles" / "work"
    launch_home.mkdir()
    secondary_home.mkdir(parents=True)
    events: list[str] = []

    monkeypatch.setattr(server, "_hermes_home", launch_home)
    monkeypatch.setattr(server, "_served_profile_homes", set())
    monkeypatch.setattr("aro_cli.profiles.get_profile_dir", lambda name: secondary_home if name == "work" else None)

    def spy_activate():
        events.append(f"activate:leased={is_profile_lease_held(secondary_home)}")

    monkeypatch.setattr(policy, "activate_multi_profile_hosting", spy_activate)

    try:
        resolved = server._profile_home("work")
        assert resolved == secondary_home
        assert events == ["activate:leased=True"]
        assert secondary_home in server._served_profile_homes
    finally:
        release_profile_reader_lease(secondary_home, force=True)


def test_gateway_reconcile_hot_add_and_unserve_order(tmp_path: Path, monkeypatch):
    import asyncio
    import agent.auxiliary_client as aux_client
    from gateway.run_profile_reconcile import GatewayProfileReconcileMixin

    home_work = tmp_path / "profiles" / "work"
    home_work.mkdir(parents=True)
    events: list[str] = []

    class DummyRunner(GatewayProfileReconcileMixin):
        def __init__(self):
            self.config = SimpleNamespace(multiplex_profiles=True)
            self._primary_profile_name = "default"
            self._running = True
            self._served_profile_homes = {}
            self._served_profile_signatures = {}
            self._profile_adapters = {}
            self._profile_configs = {}
            self._profile_failed_platforms = {}
            self._agent_cache = {}
            self.pairing_stores = {}

        def _live_resource_claims(self, active):
            return {}

        async def _start_one_profile_adapters(self, name, home, claimed):
            events.append(f"start:leased={is_profile_lease_held(home)}")
            return 1

        def _record_served_profiles(self, active, pairs):
            self._served_profile_homes = dict(pairs)

        async def _after_profiles_added(self, pairs):
            pass

    runner = DummyRunner()
    monkeypatch.setattr("gateway.run._multiplex_profile_homes", lambda cfg: [("work", home_work)])
    monkeypatch.setattr("gateway.run_profile_reconcile.profile_serve_signature", lambda h: "sig1")
    monkeypatch.setattr("gateway.run._write_runtime_status_quiet", lambda **k: None)
    monkeypatch.setattr(
        aux_client,
        "evict_cached_clients_for_home",
        lambda home: events.append(f"evict_aux:leased={is_profile_lease_held(home)}") or 0,
    )
    monkeypatch.setattr(
        "hermes_logging.release_profile_log_handlers",
        lambda home: events.append(f"release_logs:leased={is_profile_lease_held(home)}"),
    )

    async def scenario():
        await runner._apply_profile_changes({"work": home_work}, ["work"], [], [], reason="test")
        assert events == ["start:leased=True"]
        await runner._unserve_profile("work", home_work)

    try:
        asyncio.run(scenario())
        assert events == [
            "start:leased=True",
            "evict_aux:leased=True",
            "release_logs:leased=True",
        ]
        assert is_profile_lease_held(home_work) is False
    finally:
        release_profile_reader_lease(home_work, force=True)


def test_direct_provider_readers_respect_secret_scope_and_revocation(tmp_path: Path, monkeypatch):
    """SEC-01 gate 3: cli_init_mixin and models catalog must not bypass secret_scope/revocation."""
    from agent.secret_scope import UnscopedSecretError, set_multiplex_active
    import aro_cli.models as models_mod

    home = tmp_path / "managed-home"
    home.mkdir()
    (home / ".aro-openai-key-managed").write_bytes(b"aro-openai-key-managed-v1\n")
    monkeypatch.setenv("HERMES_HOME", str(home))
    monkeypatch.setenv("OPENAI_API_KEY", "sk-ambient-legacy-openai")
    monkeypatch.setenv("CUSTOM_API_KEY", "sk-custom-ambient")

    # Managed revocation must block direct os.getenv fallback in _openai_catalog().
    set_multiplex_active(False)
    assert models_mod._openai_catalog("openai", False) is None

    # Under unscoped multiplex, _custom_catalog / _openai_discovery_base_url fail closed cleanly.
    set_multiplex_active(True)
    try:
        with pytest.raises(UnscopedSecretError):
            models_mod._openai_discovery_base_url("openai")
        monkeypatch.setattr(models_mod, "_get_custom_base_url", lambda: "http://example.invalid/v1")
        monkeypatch.setattr(models_mod, "_get_model_config_dict", lambda: {})
        with pytest.raises(UnscopedSecretError):
            models_mod._custom_catalog("custom", False)
    finally:
        set_multiplex_active(False)


def test_acp_entry_load_env_acquires_lease_before_dotenv(tmp_path: Path, monkeypatch):
    import acp_adapter.entry as acp_entry

    home = tmp_path / "acp-home"
    home.mkdir()
    (home / ".env").write_text("ACP_CANARY=loaded\n", encoding="utf-8")
    events: list[tuple[str, bool]] = []

    monkeypatch.setattr(acp_entry, "get_hermes_home", lambda: home)
    monkeypatch.setattr(
        "hermes_cli.env_loader.load_hermes_dotenv",
        lambda *, hermes_home, project_env=None: (
            events.append(("load", is_profile_lease_held(hermes_home))) or [Path(hermes_home) / ".env"]
        ),
    )

    try:
        acp_entry._load_env()
        assert events == [("load", True)]
    finally:
        release_profile_reader_lease(home, force=True)
