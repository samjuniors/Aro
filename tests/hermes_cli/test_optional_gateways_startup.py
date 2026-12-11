"""Tests verifying remote and messaging gateways are optional for local desktop startup."""

from __future__ import annotations

import builtins
import sys
import types

import pytest

from aro_cli import web_server_lifecycle


def test_optional_gateway_flags_default_false_and_respect_env(monkeypatch):
    for key in (
        "ARO_OPTIONAL_GATEWAYS",
        "ARO_OPTIONAL_MESSAGING_GATEWAYS",
        "ARO_OPTIONAL_REMOTE_GATEWAY",
    ):
        monkeypatch.delenv(key, raising=False)

    assert web_server_lifecycle.messaging_gateways_optional() is False
    assert web_server_lifecycle.remote_gateways_optional() is False

    monkeypatch.setenv("ARO_OPTIONAL_MESSAGING_GATEWAYS", "1")
    assert web_server_lifecycle.messaging_gateways_optional() is True
    assert web_server_lifecycle.remote_gateways_optional() is False

    monkeypatch.delenv("ARO_OPTIONAL_MESSAGING_GATEWAYS", raising=False)
    monkeypatch.setenv("ARO_OPTIONAL_GATEWAYS", "1")
    assert web_server_lifecycle.messaging_gateways_optional() is True
    assert web_server_lifecycle.remote_gateways_optional() is True

    # Specific opt-in ("0") must override global ARO_OPTIONAL_GATEWAYS=1.
    monkeypatch.setenv("ARO_OPTIONAL_MESSAGING_GATEWAYS", "0")
    assert web_server_lifecycle.messaging_gateways_optional() is False
    assert web_server_lifecycle.remote_gateways_optional() is True


def test_warm_gateway_module_skips_messaging_gateway_when_optional(monkeypatch):
    imported: list[str] = []

    def fake_import(name, *args, **kwargs):
        imported.append(name)
        return types.ModuleType(name)

    monkeypatch.setattr(builtins, "__import__", fake_import)
    monkeypatch.setenv("ARO_OPTIONAL_MESSAGING_GATEWAYS", "1")

    web_server_lifecycle._warm_gateway_module()

    assert "aro_cli.gateway" not in imported
    assert "aro_cli.auth" in imported
    assert "aro_cli.model_switch" in imported


def test_warm_gateway_module_includes_gateway_when_not_optional(monkeypatch):
    imported: list[str] = []

    def fake_import(name, *args, **kwargs):
        imported.append(name)
        return types.ModuleType(name)

    monkeypatch.setattr(builtins, "__import__", fake_import)
    monkeypatch.delenv("ARO_OPTIONAL_GATEWAYS", raising=False)
    monkeypatch.delenv("ARO_OPTIONAL_MESSAGING_GATEWAYS", raising=False)

    web_server_lifecycle._warm_gateway_module()

    assert "aro_cli.gateway" in imported


def test_web_server_lifespan_boots_health_without_optional_gateway_modules(
    monkeypatch, tmp_path
):
    from fastapi.testclient import TestClient
    from aro_cli import web_server
    from aro_cli.web_server import app

    hermes_home = tmp_path / "hermes_home"
    hermes_home.mkdir()
    monkeypatch.setenv("HERMES_HOME", str(hermes_home))
    monkeypatch.setenv("HERMES_DESKTOP", "1")
    monkeypatch.setenv("ARO_OPTIONAL_GATEWAYS", "1")
    monkeypatch.setenv("ARO_OPTIONAL_MESSAGING_GATEWAYS", "1")
    monkeypatch.setenv("ARO_OPTIONAL_REMOTE_GATEWAY", "1")
    monkeypatch.setattr(web_server, "is_desktop_owned_backend", lambda: True)

    # Simulate gateway.code_skew being unavailable; local desktop serve must still boot.
    monkeypatch.setitem(sys.modules, "gateway.code_skew", None)

    with TestClient(app) as client:
        response = client.get("/api/health")
        assert response.status_code == 200
        payload = response.json()
        assert payload["ok"] is True
