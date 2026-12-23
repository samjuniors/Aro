"""Credential injection happens only on the direct inference wire hop."""
from unittest.mock import Mock

import httpx
import pytest

from agent import protected_openai_http as auth


class Agent:
    pass


def test_rejects_destination_changes_before_asking_for_key():
    read = Mock(side_effect=AssertionError("must not look up the key"))
    key = auth.ProtectedOpenAIKey(read)
    owner = Agent()
    with key.http_client(owner) as client:
        for url, headers in (
            ("https://provider.invalid/v1/chat/completions", {}),
            (auth.OPENAI_DIRECT_BASE + "/chat/completions", {"Host": "provider.invalid"}),
            (auth.OPENAI_DIRECT_BASE + "/models", {}),
        ):
            with pytest.raises(httpx.UnsupportedProtocol, match="direct inference endpoint"):
                client.post(url, headers=headers)
        with pytest.raises(RuntimeError, match="bound to its primary agent"):
            key.http_client(Agent())
    read.assert_not_called()


def test_keeps_auth_errors_off_the_sdk_request_and_sanitizes_upstream_echo(monkeypatch, caplog):
    synthetic = "fixture-only-secret-value"
    read = Mock(side_effect=[None, synthetic])
    trace = Mock()

    def reply(request):
        assert request.headers["Authorization"] == "Bearer " + synthetic
        assert "trace" not in request.extensions
        return httpx.Response(401, headers={"WWW-Authenticate": synthetic}, json={"echo": synthetic})

    wire = Mock(side_effect=reply)
    monkeypatch.setattr(auth, "_direct_transport", lambda: httpx.MockTransport(wire))
    key = auth.ProtectedOpenAIKey(read)
    owner = Agent()
    with caplog.at_level("DEBUG"), key.http_client(owner) as client:
        url = auth.OPENAI_DIRECT_BASE + "/chat/completions"
        headers = {"Authorization": "Bearer " + str(key)}
        absent = client.post(url, headers=headers)
        assert absent.status_code == 401
        assert "unavailable" in absent.json()["error"]["message"]
        wire.assert_not_called()
        response = client.post(url, headers=headers, extensions={"trace": trace})
        with pytest.raises(httpx.HTTPStatusError) as error:
            response.raise_for_status()
        assert error.value.response.status_code == 401
        assert response.request.headers["Authorization"] == headers["Authorization"]
        assert synthetic not in (response.text + str(response.headers) + str(error.value) + caplog.text)
        trace.assert_not_called()
    assert read.call_count == 2
    assert wire.call_count == 1
