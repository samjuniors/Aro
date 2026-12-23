"""Fresh OLYQA Cloud ID token for a model call routed through the OLYQA Cloud Gateway (ADR-0032).

The desktop main process owns the Firebase session (refresh token in OS-encrypted storage). The
worker asks for a short-lived ID token over the stdio channel when a gateway request needs one and
again after a 401; the token is never written to disk or config by the worker. Main also names the
one trusted gateway origin: the caller must not send the token anywhere else.
"""
from __future__ import annotations

import sys
from typing import NamedTuple

CLOUD_ID_TOKEN_METHOD = "aro.cloud.id_token"
_TIMEOUT_SECONDS = 15.0


class CloudIdToken(NamedTuple):
    id_token: str
    gateway_origin: str


def request_cloud_id_token(sid: str, *, timeout: float = _TIMEOUT_SECONDS) -> CloudIdToken | None:
    """The profile's current token and trusted origin, or None when not signed in, not offered, or
    no desktop client is attached (plain CLI: the server-request channel is not bound)."""
    if "tui_gateway.server" not in sys.modules:
        return None
    from tui_gateway import server_requests

    # Literal, not CLOUD_ID_TOKEN_METHOD: the contract completeness scan reads send("...") call sites.
    result = server_requests.send("aro.cloud.id_token", sid, {}, timeout=timeout) or {}
    token, origin = result.get("id_token"), result.get("gateway_origin")
    if not (isinstance(token, str) and token and isinstance(origin, str) and origin.startswith("https://")):
        return None
    return CloudIdToken(token, origin)
