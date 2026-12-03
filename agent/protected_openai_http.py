"""One direct OpenAI inference client whose actual key never enters SDK state."""
from __future__ import annotations

import weakref

import httpx

OPENAI_DIRECT_BASE = "https://api.openai.com/v1"
_OPENAI_INFERENCE_PATHS = frozenset({b"/v1/chat/completions", b"/v1/responses"})


class ProtectedOpenAIKey(str):
    """Non-secret SDK placeholder and in-process capability for one primary agent."""

    def __new__(cls, read):
        ref = super().__new__(cls, "aro-protected-openai-key")
        ref._read = read
        ref._owner = None
        return ref

    def http_client(self, owner) -> httpx.Client:
        if self._owner is None:
            self._owner = weakref.ref(owner)
        if self._owner() is not owner:
            raise RuntimeError("Protected OpenAI authentication is bound to its primary agent.")
        return httpx.Client(transport=_ProtectedTransport(self._read), trust_env=False, follow_redirects=False)


def _direct_transport() -> httpx.BaseTransport:
    # A profile/environment proxy or TLS override must not intercept vault keys.
    return httpx.HTTPTransport(trust_env=False, verify=True, http2=False)


class _ProtectedTransport(httpx.BaseTransport):
    def __init__(self, read):
        self._read = read
        self._transport = _direct_transport()

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        url = request.url
        # Validate the final SDK URL and Host header BEFORE asking main to decrypt.
        if (request.method != "POST" or url.scheme != "https" or url.netloc != b"api.openai.com"
                or url.userinfo or url.fragment or url.raw_path not in _OPENAI_INFERENCE_PATHS
                or request.headers.get_list("host") != ["api.openai.com"]):
            raise httpx.UnsupportedProtocol("Protected OpenAI authentication requires the direct inference endpoint.")
        key = self._read()
        if not key or not key.isascii() or any(not 33 <= ord(char) <= 126 for char in key):
            return httpx.Response(401, json={"error": {"message": "Protected OpenAI API key is unavailable."}})
        try:
            # The SDK's request and error/log context keep only the placeholder.
            # Do not forward callbacks that would observe the post-injection request.
            extensions = {"timeout": request.extensions["timeout"]} if "timeout" in request.extensions else {}
            private = httpx.Request(request.method, url, headers=request.headers, stream=request.stream,
                                    extensions=extensions)
            private.headers["authorization"] = f"Bearer {key}"
            response = self._transport.handle_request(private)
        except httpx.TransportError as exc:
            # A protocol/network exception may quote a header. Don't retain its raw text.
            error = type(exc)("The direct OpenAI connection failed.")
        else:
            error = None
        finally:
            if "private" in locals():
                private.headers.pop("authorization", None)
            del key
        if error is not None:
            raise error
        if not response.is_success:
            # Keep the status (including 429) but never show upstream auth errors,
            # challenge headers or redirect locations, which can echo credentials.
            response.close()
            return httpx.Response(response.status_code, json={"error": {"message": "Direct OpenAI request failed."}})
        return response

    def close(self) -> None:
        self._transport.close()
