"""Tests: ``desktop.rest`` serves the dashboard REST contract in-process.

Why: the OLYQA desktop's direct-stdio transport has no ``hermes serve``; every ``/api/*`` route it
has no dedicated RPC for goes through ``desktop.rest``. The response must be the dashboard
handler's own (authenticated, same status and body), and failures must surface as their real
HTTP status, never as a fabricated success.
"""

from __future__ import annotations

import json

import tui_gateway.server as srv


def _rest(**params):
    return srv._methods["desktop.rest"](1, params)


def test_authenticated_route_returns_the_dashboard_handlers_response():
    from fastapi.testclient import TestClient

    from aro_cli import web_server

    result = _rest(method="GET", path="/api/sessions?limit=1")["result"]
    direct = TestClient(web_server.app, base_url="http://127.0.0.1").get(
        "/api/sessions?limit=1", headers={web_server._SESSION_HEADER_NAME: web_server._SESSION_TOKEN})
    assert result["status"] == direct.status_code == 200
    assert json.loads(result["text"]).keys() == direct.json().keys()


def test_unknown_route_reports_its_real_status_and_non_api_paths_are_refused():
    assert _rest(method="GET", path="/api/definitely-not-a-route")["result"]["status"] == 404
    for path in ("/", "http://evil.example/api/status", "/api/status#x", "/static/../api/status", "/api/../index.html"):
        assert "error" in _rest(method="GET", path=path), path
    assert "error" in _rest(method="TRACE", path="/api/status")
