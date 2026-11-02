"""Real plugin RPC writes and refusals stay in their named profile under multiplex."""

import json
from pathlib import Path

import pytest

from tui_gateway import server


@pytest.fixture
def homes(tmp_path, monkeypatch):
    from agent import secret_scope

    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    launch = tmp_path / ".hermes"
    monkeypatch.setenv("HERMES_HOME", str(launch))
    monkeypatch.setattr(server, "_hermes_home", launch)
    monkeypatch.setattr(secret_scope, "_MULTIPLEX_ACTIVE", True)
    result = {name: launch / "profiles" / name for name in ("alpha", "beta")}
    for name, home in result.items():
        plugin = home / "plugins" / "scope-probe"
        plugin.mkdir(parents=True)
        (plugin / "plugin.yaml").write_text(
            "name: scope-probe\nversion: 1.0.0\nconfig_schema:\n"
            "  endpoint: {type: str}\n  token: {type: secret}\n", encoding="utf-8"
        )
        (home / "config.yaml").write_text(
            f"plugins:\n  entries:\n    scope-probe:\n      settings:\n        endpoint: {name}\n",
            encoding="utf-8",
        )
        (home / "plugins" / ".install-metadata.json").write_text(
            json.dumps({"scope-probe": {"pinned_sha": name[0] * 40}}), encoding="utf-8"
        )
    return result


def rpc(profile, action, **params):
    from hermes_constants import get_hermes_home_override

    before = get_hermes_home_override()
    response = server.handle_request({
        "id": "profile-contract", "method": "plugins.manage",
        "params": {"profile": profile, "action": action, **params},
    })
    assert get_hermes_home_override() == before
    return response


def endpoint(profile):
    response = rpc(profile, "list")
    assert "error" not in response, response
    row = next(row for row in response["result"]["plugins"] if row["key"] == "scope-probe")
    return next(field["value"] for field in row["settings_schema"] if field["key"] == "endpoint")


def test_settings_and_rejections_preserve_sibling_profile(homes):
    sibling = (homes["beta"] / "config.yaml").read_bytes()
    response = rpc("alpha", "settings", key="scope-probe", values={"endpoint": "changed"})
    assert "error" not in response, response
    assert response["result"]["ok"]
    assert endpoint("alpha") == "changed"
    assert endpoint("beta") == "beta"
    assert endpoint("alpha") == "changed"
    before = {name: (home / "config.yaml").read_bytes() for name, home in homes.items()}
    for values in ({"token": "must-not-persist"}, {"endpoint": 12}, {"unknown": "value"}):
        rejected = rpc("alpha", "settings", key="scope-probe", values=values)
        assert rejected["error"]["code"] == 4021, rejected
        assert {name: (home / "config.yaml").read_bytes() for name, home in homes.items()} == before
    assert (homes["beta"] / "config.yaml").read_bytes() == sibling


def test_removal_cleans_only_the_named_profiles_install(homes):
    sibling_plugin = homes["beta"] / "plugins" / "scope-probe" / "plugin.yaml"
    sibling_manifest = sibling_plugin.read_bytes()
    sibling_metadata = (homes["beta"] / "plugins" / ".install-metadata.json").read_bytes()
    response = rpc("alpha", "remove", name="scope-probe")
    assert "error" not in response, response
    assert response["result"]["ok"]
    assert not (homes["alpha"] / "plugins" / "scope-probe").exists()
    assert "scope-probe" not in json.loads((homes["alpha"] / "plugins" / ".install-metadata.json").read_text())
    assert endpoint("beta") == "beta"
    assert sibling_plugin.read_bytes() == sibling_manifest
    assert (homes["beta"] / "plugins" / ".install-metadata.json").read_bytes() == sibling_metadata
    missing = rpc("alpha", "settings", key="scope-probe", values={"endpoint": "resurrect"})
    assert missing["error"]["code"] == 4020, missing
    assert endpoint("beta") == "beta"
