"""Real Settings API persistence stays with its requested profile under multiplexing."""

import json
from pathlib import Path

import hermes_yaml as yaml
import pytest


@pytest.fixture
def profile_api(tmp_path, monkeypatch):
    from agent import secret_scope
    from hermes_constants import get_hermes_home
    from starlette.testclient import TestClient

    default = tmp_path / ".hermes"
    homes = {"default": default}
    for name, backend in (("default", "local"), ("alpha", "local"), ("beta", "ssh")):
        home = default if name == "default" else default / "profiles" / name
        home.mkdir(parents=True, exist_ok=True)
        (home / "config.yaml").write_text(
            yaml.safe_dump({"terminal": {"backend": backend}, "audit_sentinel": name}),
            encoding="utf-8",
        )
        (home / ".env").write_text(f"AUDIT_OTHER={name}\n", encoding="utf-8")
        homes[name] = home
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("HERMES_HOME", str(default))

    from hermes_cli import web_server
    from hermes_cli.web_routers import tools

    # Readiness probes may contact external backends; persistence/resolution remains real.
    monkeypatch.setattr(tools, "_probe_terminal_backend", lambda *_: ("ready", "fixture"))
    previous = secret_scope.is_multiplex_active()
    secret_scope.set_multiplex_active(True)
    client = TestClient(
        web_server.app,
        headers={web_server._SESSION_HEADER_NAME: web_server._SESSION_TOKEN},
    )
    ambient = get_hermes_home()
    try:
        yield client, homes
    finally:
        client.close()
        secret_scope.set_multiplex_active(previous)
        assert get_hermes_home() == ambient


def _files(home):
    return {path.relative_to(home).as_posix(): path.read_bytes()
            for path in home.rglob("*") if path.is_file()}


def test_terminal_picker_save_read_and_rejection_preserve_sibling_profiles(profile_api):
    client, homes = profile_api
    beta_before = _files(homes["beta"])
    default_config = (homes["default"] / "config.yaml").read_bytes()
    default_env = (homes["default"] / ".env").read_bytes()

    response = client.put("/api/tools/terminal/backend", params={"profile": "alpha"},
                          json={"backend": "ssh"})
    assert response.status_code == 200, response.text
    assert _files(homes["beta"]) == beta_before
    alpha_after = _files(homes["alpha"])
    response = client.put("/api/tools/terminal/backend", params={"profile": "beta"},
                          json={"backend": "local"})
    assert response.status_code == 200, response.text
    assert _files(homes["alpha"]) == alpha_after

    for name in ("alpha", "beta", "alpha"):
        response = client.get("/api/tools/terminal/backends", params={"profile": name})
        assert response.status_code == 200, response.text
        saved = yaml.safe_load((homes[name] / "config.yaml").read_text(encoding="utf-8"))
        assert response.json()["active"] == saved["terminal"]["backend"]
        assert saved["audit_sentinel"] == name
    both_before = {name: _files(homes[name]) for name in ("alpha", "beta")}
    response = client.put("/api/tools/terminal/backend", params={"profile": "alpha"},
                          json={"backend": "unregistered-audit-backend"})
    assert response.status_code == 400
    assert {name: _files(homes[name]) for name in both_before} == both_before
    assert (homes["default"] / "config.yaml").read_bytes() == default_config
    assert (homes["default"] / ".env").read_bytes() == default_env


def test_declared_memory_provider_save_keeps_schema_config_and_secrets_profile_owned(profile_api):
    client, homes = profile_api
    provider = "auditprov"
    for name in ("alpha", "beta"):
        plugin = homes[name] / "plugins" / provider
        plugin.mkdir(parents=True)
        (plugin / "__init__.py").write_text(
            "# MemoryProvider: declared schema must not import this implementation.\n"
            "raise AssertionError('provider runtime imported by Settings')\n",
            encoding="utf-8",
        )
        (plugin / "config_schema.py").write_text(
            "from plugins.memory.config_schema import ProviderConfigSchema, ProviderField\n"
            f"CONFIG_SCHEMA = ProviderConfigSchema(name='auditprov', label={name!r}, fields=(\n"
            "ProviderField(key='workspace', label='Workspace'),\n"
            "ProviderField(key='api_key', label='Key', kind='secret', env_key='AUDITPROV_API_KEY'),\n"
            "))\n",
            encoding="utf-8",
        )
        directory = homes[name] / provider
        directory.mkdir()
        (directory / "config.json").write_text(
            json.dumps({"workspace": name, "unrelated": name}), encoding="utf-8",
        )
    default_config = (homes["default"] / "config.yaml").read_bytes()
    default_env = (homes["default"] / ".env").read_bytes()
    endpoint = f"/api/memory/providers/{provider}/config"
    expected = {"alpha": "alpha", "beta": "beta"}
    for name in ("alpha", "beta"):
        sibling = "beta" if name == "alpha" else "alpha"
        sibling_before = _files(homes[sibling])
        expected[name] = f"{name}-edited"
        response = client.put(
            endpoint, params={"profile": name, "surface": "declared"},
            json={"values": {"workspace": expected[name], "api_key": f"{name}-fixture-key"}},
        )
        assert response.status_code == 200, response.text
        assert _files(homes[sibling]) == sibling_before
        stored = json.loads((homes[name] / provider / "config.json").read_text(encoding="utf-8"))
        assert stored["workspace"] == expected[name]
        assert stored["unrelated"] == name
        assert "api_key" not in stored
        assert f"{name}-fixture-key" in (homes[name] / ".env").read_text(encoding="utf-8")
        config = yaml.safe_load((homes[name] / "config.yaml").read_text(encoding="utf-8"))
        assert config["memory"]["provider"] == provider
        assert config["audit_sentinel"] == name
    for name in ("alpha", "beta", "alpha"):
        response = client.get(endpoint, params={"profile": name, "surface": "declared"})
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["label"] == name
        fields = {field["key"]: field for field in body["fields"]}
        assert fields["workspace"]["value"] == expected[name]
        assert fields["api_key"]["value"] == ""
        assert fields["api_key"]["is_set"] is True
        assert "fixture-key" not in response.text
    assert (homes["default"] / "config.yaml").read_bytes() == default_config
    assert (homes["default"] / ".env").read_bytes() == default_env
