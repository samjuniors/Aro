"""Tests: the worker half of the OLYQA Cloud ID-token bridge (ADR-0032).

The worker asks the desktop for its profile's ID token with an ``aro.cloud.id_token`` server
request; Electron main answers it (``apps/desktop/electron/aro-runtime-supervisor.ts``). These
pin the frame the supervisor matches on and the answers the provider relies on.
"""

from __future__ import annotations

import sys
import threading

import pytest

from tui_gateway import server_requests
from tui_gateway.aro_cloud_token import CLOUD_ID_TOKEN_METHOD, CloudIdToken, request_cloud_id_token


@pytest.fixture
def written(monkeypatch):
    frames: list[dict] = []
    # The bridge only runs inside the stdio worker, where tui_gateway.server binds the sinks.
    import tui_gateway.server  # noqa: F401
    server_requests.reset_for_tests()
    server_requests.bind_sinks(frames.append, lambda *_: None, lambda _sid: True)
    yield frames
    server_requests.reset_for_tests()


def _answer_when_sent(written: list[dict], response: dict) -> None:
    def answer():
        while not written:
            threading.Event().wait(0.01)
        server_requests.resolve_response({"jsonrpc": "2.0", "id": written[0]["id"], **response})

    threading.Thread(target=answer, daemon=True).start()


def test_sends_the_method_the_supervisor_answers_and_returns_token_and_origin(written):
    _answer_when_sent(written, {"result": {"id_token": "fresh", "gateway_origin": "https://gw.example"}})

    assert request_cloud_id_token("sid-1", timeout=5) == CloudIdToken("fresh", "https://gw.example")
    assert written[0]["method"] == CLOUD_ID_TOKEN_METHOD == "aro.cloud.id_token"
    assert written[0]["params"] == {"session_id": "sid-1"}


@pytest.mark.parametrize("response", [
    {"error": {"code": 4401, "message": "Sign in to OLYQA Cloud"}},
    {"result": {"id_token": "t", "gateway_origin": "http://plain.example"}},  # never over plain HTTP
    {"result": {"id_token": "", "gateway_origin": "https://gw.example"}},
])
def test_signed_out_or_untrusted_answer_yields_no_token(written, response):
    _answer_when_sent(written, response)
    assert request_cloud_id_token("sid-2", timeout=5) is None


def test_outside_the_desktop_worker_nothing_is_sent(monkeypatch):
    monkeypatch.delitem(sys.modules, "tui_gateway.server", raising=False)
    sent: list[dict] = []
    server_requests.bind_sinks(sent.append, lambda *_: None, lambda _sid: True)
    try:
        assert request_cloud_id_token("sid-3", timeout=5) is None
        assert sent == []
    finally:
        server_requests.reset_for_tests()
