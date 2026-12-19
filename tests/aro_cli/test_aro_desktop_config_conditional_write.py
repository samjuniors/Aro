"""Real dashboard config PUT/GET regression tests for OLYQA conditional edits.

Uses the existing isolated temp HERMES_HOME fixture and real FastAPI app,
rather than replacing the config repository with a mock.
"""

from __future__ import annotations

import pytest
from starlette.testclient import TestClient


@pytest.fixture
def client(_isolate_hermes_home):
    from hermes_cli.web_server import _SESSION_HEADER_NAME, _SESSION_TOKEN, app

    instance = TestClient(app)
    instance.headers[_SESSION_HEADER_NAME] = _SESSION_TOKEN
    return instance


def _before(client, path):
    record = client.get("/api/config")
    assert record.status_code == 200, record.text
    current = record.json()
    node = current
    for key in path:
        if not isinstance(node, dict) or key not in node:
            return {"path": path, "present": False}
        node = node[key]
    return {"path": path, "present": True, "value": node}


def _toggle(old):
    return not bool(old.get("value", False))


def test_schema_advertises_opt_in_conditional_writes(client):
    response = client.get("/api/config/schema")
    assert response.status_code == 200, response.text
    assert response.json()["capabilities"]["conditional_config_updates"] is True


def test_real_config_route_conflict_returns_409_without_replacing_new_value(client):
    expected = _before(client, ["checkpoints", "enabled"])
    changed = _toggle(expected)
    direct = client.put("/api/config", json={"config": {"checkpoints": {"enabled": changed}}})
    assert direct.status_code == 200, direct.text

    stale = client.put(
        "/api/config",
        json={
            "config": {"checkpoints": {"enabled": not changed}},
            "expected_fields": [expected],
        },
    )
    assert stale.status_code == 409, stale.text
    assert "changed" in stale.json()["detail"]
    assert client.get("/api/config").json()["checkpoints"]["enabled"] == changed


def test_real_config_route_allows_unrelated_edits(client):
    expected = _before(client, ["checkpoints", "enabled"])
    changed = _toggle(expected)
    external = client.put("/api/config", json={"config": {"display": {"personality": "canary"}}})
    assert external.status_code == 200, external.text

    guarded = client.put(
        "/api/config",
        json={
            "config": {"checkpoints": {"enabled": changed}},
            "expected_fields": [expected],
        },
    )
    assert guarded.status_code == 200, guarded.text
    after = client.get("/api/config").json()
    assert after["checkpoints"]["enabled"] == changed
    assert after["display"]["personality"] == "canary"


def test_legacy_unconditional_config_put_still_works(client):
    response = client.put("/api/config", json={"config": {"checkpoints": {"enabled": True}}})
    assert response.status_code == 200, response.text
    assert client.get("/api/config").json()["checkpoints"]["enabled"] is True


def test_invalid_expected_field_returns_400_without_changing_config(client):
    previous = client.get("/api/config").json()
    response = client.put(
        "/api/config",
        json={
            "config": {"checkpoints": {"enabled": True}},
            "expected_fields": [{"path": ["__proto__", "polluted"], "present": False}],
        },
    )
    assert response.status_code == 400, response.text
    assert client.get("/api/config").json() == previous


def test_present_precondition_without_original_value_is_rejected(client):
    """Pydantic defaults must not turn an omitted value into an expected null."""
    previous = client.get("/api/config").json()
    response = client.put(
        "/api/config",
        json={
            "config": {"checkpoints": {"enabled": True}},
            "expected_fields": [
                {"path": ["checkpoints", "enabled"], "present": True}
            ],
        },
    )
    assert response.status_code == 400, response.text
    assert client.get("/api/config").json() == previous


def test_large_import_keeps_conditional_writes(client):
    old = {f"option_{index}": "old" for index in range(513)}
    initial = client.put("/api/config", json={"config": {"import_fixture": old}})
    assert initial.status_code == 200, initial.text

    patch = dict.fromkeys(old, "new")
    expected = [
        {"path": ["import_fixture", key], "present": True, "value": value}
        for key, value in old.items()
    ]
    response = client.put(
        "/api/config",
        json={"config": {"import_fixture": patch}, "expected_fields": expected},
    )
    assert response.status_code == 200, response.text
    assert client.get("/api/config").json()["import_fixture"] == patch
