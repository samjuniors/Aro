"""Tests: ``desktop.services.start`` hosts the desktop background loops once per worker.

Why: under the native direct-stdio transport no ``hermes serve`` lifespan runs. Every profile
worker must run its own session-maintenance loop (it sweeps only that profile), while the
all-profiles cron ticker has a single owner, the primary worker (``cron: true``). Electron calls
the RPC on every "ready" status, so a repeat must never start a second loop.
"""

from __future__ import annotations

import threading

import pytest

import tui_gateway.server as srv


@pytest.fixture
def calls(monkeypatch):
    from aro_cli import free_tier_bootstrap, web_server, web_server_sessions

    counts = {"cron": 0, "free_tier": 0, "maintenance": 0}
    ran = threading.Event()

    def cron(stop_event, interval=60):
        counts["cron"] += 1

    async def maintenance():
        counts["maintenance"] += 1
        ran.set()

    def free_tier():
        counts["free_tier"] += 1

    monkeypatch.setattr(web_server, "_start_desktop_cron_ticker", cron)
    monkeypatch.setattr(free_tier_bootstrap, "start_background_bootstrap", free_tier)
    monkeypatch.setattr(web_server_sessions, "_auto_archive_ticker_loop", maintenance)
    srv._DESKTOP_SERVICES.clear()
    yield counts, ran
    srv._DESKTOP_SERVICES.clear()


def _start(rid, **params):
    return srv._methods["desktop.services.start"](rid, params)["result"]


def test_secondary_worker_runs_maintenance_but_never_the_shared_cron_ticker(calls):
    counts, ran = calls
    assert _start(1) == {"maintenance": True, "cron": False}
    assert ran.wait(5)
    assert counts == {"cron": 0, "free_tier": 0, "maintenance": 1}


def test_primary_worker_adds_the_cron_ticker_and_repeats_start_nothing_twice(calls):
    counts, ran = calls
    _start(1)
    assert _start(2, cron=True)["cron"] is True
    _start(3, cron=True)
    assert ran.wait(5)
    assert counts == {"cron": 1, "free_tier": 1, "maintenance": 1}
