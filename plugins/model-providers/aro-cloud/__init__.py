"""Aro Cloud Gateway provider (ADR-0032): OpenAI-compatible models relayed through the user's
Aro Cloud Gateway with their own provider key.

Opt-in only: a profile selects ``provider: aro-cloud`` with ``model.base_url`` set to
``https://<gateway>/v1/ai/openai``. Each request carries the user's provider key
(``X-Aro-Provider-Key``, resolved from ``OPENAI_API_KEY`` like any OpenAI-compatible provider) and a
short-lived Firebase ID token the desktop main process hands the worker on demand. The token is
attached only when the request goes to the one https origin main names; otherwise, or when the
profile is not signed in, nothing is attached and the gateway answers 401 — never a silent
re-route. Tools and approvals stay local; this only changes where model calls go.
"""

from __future__ import annotations

import base64
import inspect
import json
import re
import threading
import time
from typing import Any

import httpx

from providers import register_provider
from providers.base import ProviderProfile

_REFRESH_MARGIN_SECONDS = 300


def _jwt_exp(token: str) -> float:
    """Expiry claim for cache timing only (the gateway verifies the signature); 0 = unknown."""
    try:
        payload = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        return float(claims.get("exp") or 0)
    except (IndexError, ValueError, TypeError):
        return 0.0


def _current_session_id() -> str:
    """The live runtime session executing this turn, for server-request routing and replay."""
    import sys

    server = sys.modules.get("tui_gateway.server")
    record = server._current_runtime_session_record.get() if server else None
    if record is not None:
        for sid, session in list(server._sessions.items()):
            if session is record:
                return sid
    return "aro-cloud"


class AroCloudAuth(httpx.Auth):
    """Per-request gateway auth: fresh ID token + the user's provider key, pinned to one origin."""

    def __init__(self, provider_key: str, fetch_token=None) -> None:
        if fetch_token is None:
            from tui_gateway.aro_cloud_token import request_cloud_id_token

            fetch_token = lambda: request_cloud_id_token(_current_session_id())  # noqa: E731
        self._provider_key = provider_key
        self._fetch = fetch_token
        self._lock = threading.Lock()
        self._cached = None

    def _token(self, *, force: bool):
        with self._lock:
            cached = self._cached
            if force or cached is None or _jwt_exp(cached.id_token) - _REFRESH_MARGIN_SECONDS < time.time():
                self._cached = cached = self._fetch()
            return cached

    def _sign(self, request: httpx.Request, token) -> bool:
        request.headers.pop("Authorization", None)  # the SDK's placeholder bearer never leaves
        request.headers.pop("X-Aro-Provider-Key", None)
        if token is None or f"{request.url.scheme}://{request.url.netloc.decode()}" != token.gateway_origin:
            return False
        request.headers["Authorization"] = f"Bearer {token.id_token}"
        request.headers["X-Aro-Provider-Key"] = self._provider_key
        return True

    def auth_flow(self, request: httpx.Request):
        signed = self._sign(request, self._token(force=False))
        response = yield request
        # The gateway checks the token before quota and before calling the provider, so a 401
        # spent nothing: one resend with a freshly issued token is safe. Nothing else is retried.
        if signed and response.status_code == 401 and self._sign(request, self._token(force=True)):
            yield request


class AroCloudProfile(ProviderProfile):
    """OpenAI client whose auth is the per-request :class:`AroCloudAuth`."""

    def create_client(self, **client_kwargs: Any) -> Any | None:
        import openai

        accepted = set(inspect.signature(openai.OpenAI.__init__).parameters) - {"self"}
        kwargs = {key: value for key, value in client_kwargs.items() if key in accepted}
        provider_key = str(kwargs.get("api_key") or "")
        http_client = kwargs.get("http_client") or httpx.Client(
            timeout=kwargs.get("timeout"), verify=client_kwargs.get("http_verify", True))
        http_client.auth = AroCloudAuth(provider_key)
        kwargs.update(
            api_key="aro-cloud-replaced-per-request",
            http_client=http_client,
            # No SDK-level retries: an uncertain POST may already have been billed (ADR-0030).
            max_retries=0,
        )
        return openai.OpenAI(**kwargs)


# The gateway's own rejection ({"error": {"code": "unauthorized"}}) means the Aro Cloud sign-in is
# missing or expired; a 401 the provider returned for the user's key passes through with the
# provider's own body ("invalid_api_key", …) and keeps the normal update-your-key recovery.
_GATEWAY_UNAUTHORIZED = re.compile(r"""["']code["']\s*:\s*["']unauthorized["']""")


def _auth_error_code(error_text: str) -> str | None:
    return "aro_cloud_sign_in" if _GATEWAY_UNAUTHORIZED.search(error_text or "") else None


aro_cloud = AroCloudProfile(
    auth_error_code=_auth_error_code,
    name="aro-cloud",
    aliases=("aro-cloud-gateway", "aro_cloud"),
    display_name="Aro Cloud Gateway",
    description="Your own provider key, relayed through your signed-in Aro Cloud Gateway (opt-in)",
    env_vars=("OPENAI_API_KEY",),
    supports_model_listing=False,
    supports_health_check=False,
)

register_provider(aro_cloud)
