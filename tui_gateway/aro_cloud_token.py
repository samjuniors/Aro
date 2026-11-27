"""Fresh Aro Cloud ID token for a model call routed through the Aro Cloud Gateway (ADR-0032).

The desktop main process owns the Firebase session (refresh token in OS-encrypted storage). The
worker asks for a short-lived ID token over the stdio channel when it builds a gateway client and
again after a 401; the token is never written to disk or config by the worker.
"""
from __future__ import annotations

from tui_gateway import server_requests

CLOUD_ID_TOKEN_METHOD = "aro.cloud.id_token"
_TIMEOUT_SECONDS = 15.0


def request_cloud_id_token(sid: str, *, timeout: float = _TIMEOUT_SECONDS) -> str | None:
    """The profile's current ID token, or None when not signed in / no desktop client answers."""
    result = server_requests.send(CLOUD_ID_TOKEN_METHOD, sid, {}, timeout=timeout)
    token = (result or {}).get("id_token")
    return token if isinstance(token, str) and token else None
