"""Unit tests for the ``aro-cloud`` provider profile (ADR-0032).

The profile's client must: carry the user's own provider key and a fresh ID token only to the
trusted gateway origin main names; resend exactly once after the GATEWAY's own 401 with a newly
issued token (it rejects before spending quota or calling the provider); never resend a provider's
401 or anything else, nor let the agent loop resend an uncertain POST; and,
when the profile is not signed in, send nothing secret so the gateway's 401 surfaces honestly.
"""

from __future__ import annotations

import base64
import json
import time

import httpx
import pytest

from tui_gateway import aro_cloud_token
from tui_gateway.aro_cloud_token import CloudIdToken

GATEWAY = "https://gw.example"
GATEWAY_401 = {"error": {"code": "unauthorized", "message": "Authentication failed.", "source": "aro-gateway"}}
GATEWAY_401_HEADERS = {"x-aro-gateway-error": "unauthorized"}
OK = {"id": "c1", "object": "chat.completion", "created": 1, "model": "gpt-x",
      "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": "hi"}}]}


def _jwt(exp: float) -> str:
    claims = base64.urlsafe_b64encode(json.dumps({"exp": exp}).encode()).decode().rstrip("=")
    return f"h.{claims}.s"


@pytest.fixture
def profile():
    import model_tools  # noqa: F401 — triggers discovery
    import providers

    found = providers.get_provider_profile("aro-cloud")
    assert found is not None, "aro-cloud provider profile must be registered"
    return found


@pytest.fixture
def tokens(monkeypatch):
    issued: list[CloudIdToken | None] = []
    queue: list[CloudIdToken | None] = []

    def fake_request(_sid, **_kw):
        token = queue.pop(0) if queue else None
        issued.append(token)
        return token

    monkeypatch.setattr(aro_cloud_token, "request_cloud_id_token", fake_request)
    return queue, issued


def _client(profile, handler, base_url=f"{GATEWAY}/v1/ai/openai"):
    # Snapshot at send time: httpx re-sends the same (mutated) Request object after a 401.
    seen: list[httpx.Request] = []

    def record(request: httpx.Request) -> httpx.Response:
        seen.append(httpx.Request(request.method, request.url, headers=dict(request.headers)))
        return handler(len(seen))

    client = profile.create_client(api_key="sk-user-own", base_url=base_url,
                                   http_client=httpx.Client(transport=httpx.MockTransport(record)),
                                   some_future_core_key=True)
    return client, seen


def _chat(client):
    return client.chat.completions.create(model="gpt-x", messages=[{"role": "user", "content": "hi"}])


def test_signs_only_the_trusted_origin_with_token_and_own_key(profile, tokens):
    queue, _ = tokens
    queue.append(CloudIdToken(_jwt(time.time() + 3600), GATEWAY))
    client, seen = _client(profile, lambda _n: httpx.Response(200, json=OK))

    assert _chat(client).choices[0].message.content == "hi"
    assert seen[0].url == f"{GATEWAY}/v1/ai/openai/chat/completions"
    assert seen[0].headers["authorization"].startswith("Bearer h.")
    assert seen[0].headers["x-aro-provider-key"] == "sk-user-own"


def test_other_origin_or_signed_out_gets_no_secrets(profile, tokens):
    queue, _ = tokens
    queue.append(CloudIdToken(_jwt(time.time() + 3600), GATEWAY))
    client, seen = _client(profile, lambda _n: httpx.Response(401, json={"error": "unauthorized"}),
                           base_url="https://attacker.example/v1/ai/openai")
    with pytest.raises(Exception):
        _chat(client)
    assert len(seen) == 1
    assert "x-aro-provider-key" not in seen[0].headers
    assert "aro-cloud-replaced" not in seen[0].headers.get("authorization", "")
    assert "h." not in seen[0].headers.get("authorization", "")

    client, seen = _client(profile, lambda _n: httpx.Response(401, json={"error": "unauthorized"}))
    with pytest.raises(Exception):
        _chat(client)  # queue empty: not signed in
    assert len(seen) == 1 and "x-aro-provider-key" not in seen[0].headers


def test_401_resends_once_with_a_fresh_token_and_never_more(profile, tokens):
    queue, issued = tokens
    queue.extend([CloudIdToken(_jwt(time.time() + 3600), GATEWAY), CloudIdToken(_jwt(time.time() + 7200), GATEWAY)])
    client, seen = _client(profile, lambda n: httpx.Response(401, json=GATEWAY_401, headers=GATEWAY_401_HEADERS) if n == 1
                           else httpx.Response(200, json=OK))
    assert _chat(client).choices[0].message.content == "hi"
    assert len(seen) == 2 and len(issued) == 2
    assert seen[0].headers["authorization"] != seen[1].headers["authorization"]

    queue.extend([CloudIdToken(_jwt(time.time() + 3600), GATEWAY)] * 2)
    client, seen = _client(profile, lambda _n: httpx.Response(401, json=GATEWAY_401, headers=GATEWAY_401_HEADERS))
    with pytest.raises(Exception):
        _chat(client)
    assert len(seen) == 2, "a second 401 is final"


def test_provider_401_for_the_users_key_is_not_resent(profile, tokens):
    queue, issued = tokens
    queue.extend([CloudIdToken(_jwt(time.time() + 3600), GATEWAY)] * 2)
    # Same code a gateway 401 carries, relayed from the provider: no gateway header, so no resend.
    relayed = {"error": {"message": "bad key", "code": "unauthorized"}}
    client, seen = _client(profile, lambda _n: httpx.Response(401, json=relayed))
    with pytest.raises(Exception):
        _chat(client)
    assert len(seen) == 1, "the gateway already counted this call"


def test_each_request_asks_main_for_the_current_account(profile, tokens):
    queue, issued = tokens
    queue.extend([CloudIdToken(_jwt(time.time() + 3600), GATEWAY), None])
    client, seen = _client(profile, lambda _n: httpx.Response(200, json=OK))
    _chat(client)
    _chat(client)  # signed out in between: the second call must carry no token
    assert len(issued) == 2
    assert seen[0].headers["x-aro-provider-key"] == "sk-user-own"
    assert "x-aro-provider-key" not in seen[1].headers


def test_provider_or_gateway_errors_are_never_retried(profile, tokens):
    queue, _ = tokens
    queue.append(CloudIdToken(_jwt(time.time() + 3600), GATEWAY))
    client, seen = _client(profile, lambda _n: httpx.Response(502, json={"error": "provider_unavailable"}))
    with pytest.raises(Exception):
        _chat(client)
    assert len(seen) == 1, "an uncertain POST may already be billed"


@pytest.mark.parametrize("reason", ["auth", "auth_permanent"])
def test_gateway_sign_in_rejection_gets_its_own_recovery_and_a_bad_key_keeps_update_key(profile, reason):
    from agent.error_surface import build_error_surface_from_result

    gateway_says = ("Error code: 401 - {'error': {'code': 'unauthorized', 'message': 'Authentication required.', "
                    "'source': 'aro-gateway'}}")
    surface = build_error_surface_from_result({"error": gateway_says, "failure_reason": reason}, provider="aro-cloud")
    assert surface["layer"] == "auth"
    assert surface["code"] == "aro_cloud_sign_in"
    assert "auth_kind" not in surface and "api_key_env" not in surface

    for provider_says in ("Error code: 401 - {'error': {'message': 'Incorrect API key provided', "
                          "'type': 'invalid_request_error', 'code': 'invalid_api_key'}}",
                          "Error code: 401 - {'error': {'message': 'bad key', 'code': 'unauthorized'}}"):
        surface = build_error_surface_from_result({"error": provider_says, "failure_reason": reason},
                                                  provider="aro-cloud")
        assert surface["code"] == reason
        assert surface["auth_kind"] == "api_key"


@pytest.mark.parametrize("status, cause, retried", [
    (None, httpx.ReadTimeout("read"), False),
    (None, httpx.ConnectError("refused"), True),
    (502, None, False),
    (503, None, False),
    (429, None, True),
])
def test_agent_loop_does_not_resend_a_post_that_may_be_billed(profile, status, cause, retried):
    from agent.error_classifier import classify_api_error

    class _Err(Exception):
        status_code = status

    error = _Err("boom")
    error.__cause__ = cause
    verdict = classify_api_error(error, provider="aro-cloud", model="gpt-x")
    assert verdict.retryable is retried


def test_a_streamed_success_is_not_read_by_auth(profile, tokens):
    queue, _ = tokens
    queue.append(CloudIdToken(_jwt(time.time() + 3600), GATEWAY))
    chunks = iter([b'data: {"id":"c1","object":"chat.completion.chunk","created":1,"model":"gpt-x",'
                   b'"choices":[{"index":0,"delta":{"content":"hi"}}]}\n\n', b"data: [DONE]\n\n"])
    pulled: list[bytes] = []

    class _Body(httpx.SyncByteStream):
        def __iter__(self):
            for chunk in chunks:
                pulled.append(chunk)
                yield chunk

    client, _ = _client(profile, lambda _n: httpx.Response(
        200, headers={"content-type": "text/event-stream"}, stream=_Body()))
    stream = client.chat.completions.create(model="gpt-x", messages=[{"role": "user", "content": "hi"}],
                                            stream=True)
    first = next(iter(stream))
    assert first.choices[0].delta.content == "hi"
    assert len(pulled) == 1, "the stream must reach the caller unread"


@pytest.mark.parametrize("code, terminal", [("daily_ai_limit", True), ("daily_request_limit", True), (None, False)])
def test_gateway_daily_quota_is_not_retried_by_the_agent_loop(profile, code, terminal):
    import openai
    from agent.error_classifier import classify_api_error

    headers = {"x-aro-gateway-error": code, "retry-after": "3600"} if code else {"retry-after": "3"}
    response = httpx.Response(429, headers=headers, json={"error": {"code": code or "rate_limit_exceeded"}},
                              request=httpx.Request("POST", f"{GATEWAY}/v1/ai/openai/chat/completions"))
    error = openai.RateLimitError("limited", response=response, body=None)
    verdict = classify_api_error(error, provider="aro-cloud", model="gpt-x")
    assert (verdict.retryable is False) is terminal
