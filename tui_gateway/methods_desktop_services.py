"""``desktop.services.start``: host the desktop's background services in the native worker.

Under the native direct-stdio transport no ``hermes serve`` runs, so nothing would tick cron or
run session maintenance. The desktop asks its primary-profile worker to host the SAME loops the
dashboard lifespan starts for a desktop-owned backend: ``web_server._start_desktop_cron_ticker``
(ticks every local profile's store, cross-process safe via each store's ``cron/.tick.lock``, and
yields to a running messaging gateway) and ``_auto_archive_ticker_loop`` (auto-archive and skill
maintenance for this profile). Idempotent for the life of the worker process.

Bodies are rebound onto server.py's globals (method_ctx.bind_module) and reference them bare.
"""

from __future__ import annotations

import threading

from .method_ctx import HandlerRegistry, bind_module

_registry = HandlerRegistry()
method = _registry.method

_DESKTOP_SERVICES: dict = {}
_DESKTOP_SERVICES_LOCK = threading.Lock()


@method("desktop.services.start")
def _(rid, params: dict) -> dict:
    import asyncio
    import threading

    with _DESKTOP_SERVICES_LOCK:
        started = bool(_DESKTOP_SERVICES)
        if not started:
            try:
                from aro_cli.web_server import _start_desktop_cron_ticker
                from aro_cli.web_server_sessions import _auto_archive_ticker_loop
            except Exception as e:
                return _err(rid, 5610, f"desktop services unavailable: {e}")
            stop = threading.Event()
            threading.Thread(target=_start_desktop_cron_ticker, args=(stop,), daemon=True,
                             name="desktop-cron-ticker").start()
            threading.Thread(target=lambda: asyncio.run(_auto_archive_ticker_loop()), daemon=True,
                             name="desktop-maintenance").start()
            _DESKTOP_SERVICES["stop"] = stop
    return _ok(rid, {"cron": True, "maintenance": True, "already_running": started})


def register(server) -> None:
    bind_module(globals(), server, skip=("_",))
