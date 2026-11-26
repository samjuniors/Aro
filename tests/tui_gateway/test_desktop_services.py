"""Tests: ``desktop.services.start`` hosts the desktop background loops exactly once.

Why: under the native direct-stdio transport no ``hermes serve`` lifespan runs, so the desktop's
primary worker must run the dashboard's own cron ticker and session-maintenance loop. Electron
calls the RPC on every "ready" status, so a repeat must never start a second ticker.
"""

from __future__ import annotations

import threading

import pytest

import tui_gateway.server as srv


@pytest.fixture
def started(monkeypatch):
    from aro_cli import web_server, web_server_sessions

    calls = {"cron": 0, "maintenance": 0}
    ran = threading.Event()

    def cron(stop_event, interval=60):
        calls["cron"] += 1
        assert isinstance(stop_event, threading.Event)

    async def maintenance():
        calls["maintenance"] += 1
        ran.set()

    monkeypatch.setattr(web_server, "_start_desktop_cron_ticker", cron)
    monkeypatch.setattr(web_server_sessions, "_auto_archive_ticker_loop", maintenance)
    srv._DESKTOP_SERVICES.clear()
    yield calls, ran
    srv._DESKTOP_SERVICES.clear()


def test_starts_the_dashboard_cron_and_maintenance_loops_once(started):
    calls, ran = started
    first = srv._methods["desktop.services.start"](1, {})["result"]
    second = srv._methods["desktop.services.start"](2, {})["result"]

    assert ran.wait(5)
    assert calls == {"cron": 1, "maintenance": 1}
    assert first["already_running"] is False
    assert second["already_running"] is True
