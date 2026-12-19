"""``desktop.rest``: serve the dashboard REST API in-process for the direct-stdio desktop.

OLYQA Desktop without ``olyqa serve`` still needs every ``/api/*`` contract (config, env, models,
cron, files, profiles, ...). Re-deriving each DTO in the Electron bridge duplicates the dashboard
handlers and drifts from them, so this RPC dispatches the request into the SAME FastAPI app over
ASGI — no socket, no port, the same validation, auth middleware and response shapes
(``web_server._dashboard_selftest_once`` is the precedent).

The app's lifespan is NOT run here: its background services (cron ticker, auto-archive, PTY
reaper, hosted rooms) belong to whichever process owns them, and routes already tolerate a
missing lifespan (``web_server._app_state_default``).

Bodies are rebound onto server.py's globals (method_ctx.bind_module) and reference them bare.
"""

from __future__ import annotations

import threading

from .method_ctx import HandlerRegistry, bind_module

_registry = HandlerRegistry()
method = _registry.method

_DESKTOP_REST_ERR = 5600
_DESKTOP_REST_METHODS = frozenset({"GET", "POST", "PUT", "PATCH", "DELETE"})
# One long-lived loop: app.state asyncio primitives bind to the loop that first uses them.
_DESKTOP_REST_STATE: dict = {}
_DESKTOP_REST_LOCK = threading.Lock()


def _desktop_rest_runtime():
    with _DESKTOP_REST_LOCK:
        if "loop" not in _DESKTOP_REST_STATE:
            import asyncio
            import threading

            import httpx

            from aro_cli import web_server

            loop = asyncio.new_event_loop()
            threading.Thread(target=loop.run_forever, daemon=True, name="desktop-rest-asgi").start()
            # Loopback base_url so the Host-header middleware accepts the request.
            client = httpx.AsyncClient(transport=httpx.ASGITransport(app=web_server.app),
                                       base_url="http://127.0.0.1", timeout=None)
            _DESKTOP_REST_STATE.update(loop=loop, client=client, web_server=web_server)
        return _DESKTOP_REST_STATE


@method("desktop.rest")
def _(rid, params: dict) -> dict:
    verb = str(params.get("method") or "GET").upper()
    path = str(params.get("path") or "")
    # Only relative API paths: never a full URL, fragment or the SPA/static tree.
    route = path.split("?", 1)[0]
    if (verb not in _DESKTOP_REST_METHODS or not route.startswith("/api/") or "#" in path
            or "\\" in route or ".." in route.split("/")):
        return _err(rid, 4002, "desktop.rest requires a supported method and a relative /api/ path")
    import asyncio
    import base64

    upload = params.get("upload")
    future = None
    try:
        rt = _desktop_rest_runtime()
        web_server = rt["web_server"]
        # The token is this process's own; the stdio pipe is reachable only by the desktop main process.
        kwargs: dict = {"headers": {web_server._SESSION_HEADER_NAME: web_server._SESSION_TOKEN}}
        if isinstance(upload, dict):
            kwargs["files"] = {"file": (str(upload.get("filename") or "file"),
                                        base64.b64decode(str(upload.get("bytes_b64") or ""), validate=True),
                                        str(upload.get("content_type") or "application/octet-stream"))}
        elif "body" in params and params["body"] is not None:
            kwargs["json"] = params["body"]
        timeout_s = params.get("timeout_ms")
        timeout_s = float(timeout_s) / 1000 if isinstance(timeout_s, (int, float)) and timeout_s > 0 else None
        future = asyncio.run_coroutine_threadsafe(rt["client"].request(verb, path, **kwargs), rt["loop"])
        resp = future.result(timeout=timeout_s)
    except TimeoutError:
        if future is not None:
            future.cancel()
        return _err(rid, _DESKTOP_REST_ERR, f"desktop.rest timed out: {verb} {path}")
    except Exception as e:
        return _err(rid, _DESKTOP_REST_ERR, f"desktop.rest failed: {verb} {path}: {e}")
    return _ok(rid, {"status": resp.status_code, "content_type": resp.headers.get("content-type", ""),
                     "text": resp.text})


def register(server) -> None:
    bind_module(globals(), server, skip=("_",))
