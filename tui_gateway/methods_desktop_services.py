"""``desktop.services.start``: host the desktop's background services in the native worker.

Under the native direct-stdio transport no ``hermes serve`` runs, so nothing would tick cron or
run session maintenance. The desktop asks its native workers to host the SAME loops the dashboard
lifespan starts for a desktop-owned backend:

* ``_auto_archive_ticker_loop`` (auto-archive and skill maintenance) sweeps THIS process's
  profile only, so every profile worker runs it, as every pooled per-profile backend did.
* ``web_server._start_desktop_cron_ticker`` ticks EVERY local profile's store (cross-process safe
  via each store's ``cron/.tick.lock``, yielding to a running messaging gateway), so only the
  primary profile's worker is asked for it (``cron: true``).
* ``free_tier_bootstrap.start_background_bootstrap`` is the one place the free-tier identity and
  setup record are created (guest onboarding); the dashboard lifespan runs it once per launch, so
  the primary worker (``cron: true``) runs it here.

Each loop starts at most once per worker process; repeated calls are no-ops.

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

    want_cron = params.get("cron") is True
    with _DESKTOP_SERVICES_LOCK:
        try:
            from aro_cli.web_server_sessions import _auto_archive_ticker_loop
            if want_cron:
                from aro_cli.web_server import _start_desktop_cron_ticker
        except Exception as e:
            return _err(rid, 5610, f"desktop services unavailable: {e}")
        if "maintenance" not in _DESKTOP_SERVICES:
            threading.Thread(target=lambda: asyncio.run(_auto_archive_ticker_loop()), daemon=True,
                             name="desktop-maintenance").start()
            _DESKTOP_SERVICES["maintenance"] = True
        if want_cron and "cron" not in _DESKTOP_SERVICES:
            stop = threading.Event()
            threading.Thread(target=_start_desktop_cron_ticker, args=(stop,), daemon=True,
                             name="desktop-cron-ticker").start()
            _DESKTOP_SERVICES["cron"] = stop
        if want_cron and "free_tier" not in _DESKTOP_SERVICES:
            try:
                from aro_cli.free_tier_bootstrap import start_background_bootstrap

                start_background_bootstrap()
                _DESKTOP_SERVICES["free_tier"] = True
            except Exception:
                logger.warning("free-tier bootstrap did not start in the native worker", exc_info=True)
    return _ok(rid, {"maintenance": True, "cron": "cron" in _DESKTOP_SERVICES})


def register(server) -> None:
    bind_module(globals(), server, skip=("_",))
