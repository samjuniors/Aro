"""OLYQA Cloud Gateway provider (ADR-0032): OpenAI-compatible models relayed through the user's
OLYQA Cloud Gateway with their own provider key.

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

# The gateway's own rejection (checked before quota and before the provider is called) means the
# OLYQA Cloud sign-in is missing or expired. The gateway relays a provider's status and body but never
# its headers, so only the gateway can set ``x-aro-gateway-error``; its own bodies also carry
# ``"source": "aro-gateway"``, the one marker the error text (no headers) still has.
_GATEWAY_ERROR_HEADER = "x-aro-gateway-error"
_UNAUTHORIZED_CODE = re.compile(r"""["']code["']\s*:\s*["']unauthorized["']""")
_GATEWAY_SOURCE = re.compile(r"""["']source["']\s*:\s*["']aro-gateway["']""")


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
        # Decided from the header alone so no response body (an SSE stream) is read here.
        if (signed and response.status_code == 401
                and response.headers.get(_GATEWAY_ERROR_HEADER) == "unauthorized"
                and self._sign(request, self._fetch())):
            yield request


_GATEWAY_DAILY_QUOTA = frozenset({"daily_request_limit", "daily_ai_limit"})


def _classify_api_error(error: Any, *, status_code: int | None = None, **_kw: Any) -> dict | None:
    """Stop the agent loop resending a POST that may already be counted and billed (ADR-0030): a
    timeout after the request left, or a 5xx from the gateway/provider. A connect failure sent
    nothing, so it keeps the normal retry. The gateway's daily quota is a quota wall (it lifts
    tomorrow, not within any backoff), classified as ``billing`` like the built-in quota walls."""
    headers = getattr(getattr(error, "response", None), "headers", None) or {}
    if status_code == 429 and headers.get(_GATEWAY_ERROR_HEADER) in _GATEWAY_DAILY_QUOTA:
        return {"reason": "billing", "retryable": False, "should_fallback": True}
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
    text = error_text or ""
    return "aro_cloud_sign_in" if _UNAUTHORIZED_CODE.search(text) and _GATEWAY_SOURCE.search(text) else None


aro_cloud = AroCloudProfile(
    auth_error_code=_auth_error_code,
    classify_api_error=_classify_api_error,
    name="aro-cloud",
    aliases=("aro-cloud-gateway", "aro_cloud"),
    display_name="OLYQA Cloud Gateway",
    description="Your own provider key, relayed through your signed-in OLYQA Cloud Gateway (opt-in)",
    env_vars=("OPENAI_API_KEY",),
    supports_model_listing=False,
    supports_health_check=False,
)

register_provider(aro_cloud)
