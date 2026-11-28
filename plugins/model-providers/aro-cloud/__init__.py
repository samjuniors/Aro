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

import inspect
import re
from typing import Any

import httpx

from providers import register_provider
from providers.base import ProviderProfile

# The gateway's own rejection ({"error": {"code": "unauthorized"}}, checked before quota and before
# the provider is called) means the Aro Cloud sign-in is missing or expired. A 401 the provider
# returned for the user's key passes through with the provider's own body ("invalid_api_key", …).
_GATEWAY_UNAUTHORIZED = re.compile(r"""["']code["']\s*:\s*["']unauthorized["']""")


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
    """Per-request gateway auth: the profile's current ID token + the user's provider key, pinned
    to one origin. The token is asked of main on every request, never cached here, so a sign-out
    or account switch in the desktop takes effect on the next call."""

    requires_response_body = True  # the 401 resend depends on whose 401 it is

    def __init__(self, provider_key: str, fetch_token=None) -> None:
        if fetch_token is None:
            from tui_gateway.aro_cloud_token import request_cloud_id_token

            fetch_token = lambda: request_cloud_id_token(_current_session_id())  # noqa: E731
        self._provider_key = provider_key
        self._fetch = fetch_token

    def _sign(self, request: httpx.Request, token) -> bool:
        request.headers.pop("Authorization", None)  # the SDK's placeholder bearer never leaves
        request.headers.pop("X-Aro-Provider-Key", None)
        if token is None or f"{request.url.scheme}://{request.url.netloc.decode()}" != token.gateway_origin:
            return False
        request.headers["Authorization"] = f"Bearer {token.id_token}"
        request.headers["X-Aro-Provider-Key"] = self._provider_key
        return True

    def auth_flow(self, request: httpx.Request):
        signed = self._sign(request, self._fetch())
        response = yield request
        # Only the gateway's own 401 spent nothing (no quota, no provider call), so only it gets one
        # resend with a freshly issued token. A provider's 401 was already counted: never resent.
        if (signed and response.status_code == 401 and _GATEWAY_UNAUTHORIZED.search(response.text)
                and self._sign(request, self._fetch())):
            yield request


def _classify_api_error(error: Any, *, status_code: int | None = None, **_kw: Any) -> dict | None:
    """Stop the agent loop resending a POST that may already be counted and billed (ADR-0030): a
    timeout after the request left, or a 5xx from the gateway/provider. A connect failure sent
    nothing, so it keeps the normal retry."""
    if status_code is None:
        cause = getattr(error, "__cause__", None) or error
        if isinstance(cause, (httpx.ConnectError, httpx.ConnectTimeout)):
            return None
        if not isinstance(cause, (httpx.TimeoutException, httpx.RemoteProtocolError, httpx.ReadError)):
            return None
        return {"reason": "timeout", "retryable": False}
    if status_code in (503, 529):
        return {"reason": "overloaded", "retryable": False}
    if status_code >= 500:
        return {"reason": "server_error", "retryable": False}
    return None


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


def _auth_error_code(error_text: str) -> str | None:
    return "aro_cloud_sign_in" if _GATEWAY_UNAUTHORIZED.search(error_text or "") else None


aro_cloud = AroCloudProfile(
    auth_error_code=_auth_error_code,
    classify_api_error=_classify_api_error,
    name="aro-cloud",
    aliases=("aro-cloud-gateway", "aro_cloud"),
    display_name="Aro Cloud Gateway",
    description="Your own provider key, relayed through your signed-in Aro Cloud Gateway (opt-in)",
    env_vars=("OPENAI_API_KEY",),
    supports_model_listing=False,
    supports_health_check=False,
)

register_provider(aro_cloud)
