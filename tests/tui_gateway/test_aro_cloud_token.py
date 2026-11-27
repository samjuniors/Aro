"""Tests: the worker half of the Aro Cloud ID-token bridge (ADR-0032).

The worker asks the desktop for its profile's ID token with an ``aro.cloud.id_token`` server
request; Electron main answers it (``apps/desktop/electron/aro-runtime-supervisor.ts``). These
pin the frame the supervisor matches on and the answers the provider will rely on.
"""

from __future__ import annotations

import threading

import pytest

from tui_gateway import server_requests
from tui_gateway.aro_cloud_token import CLOUD_ID_TOKEN_METHOD, request_cloud_id_token


@pytest.fixture
def written():
    frames: list[dict] = []
    server_requests.reset_for_tests()
    server_requests.bind_sinks(frames.append, lambda *_: None, lambda _sid: True)
    yield frames
    server_requests.reset_for_tests()


def _answer_when_sent(written: list[dict], response: dict) -> threading.Thread:
    def answer():
        while not written:
            threading.Event().wait(0.01)
        server_requests.resolve_response({"jsonrpc": "2.0", "id": written[0]["id"], **response})

    thread = threading.Thread(target=answer, daemon=True)
    thread.start()
    return thread


def test_sends_the_method_the_supervisor_answers_and_returns_the_token(written):
    _answer_when_sent(written, {"result": {"id_token": "fresh-id-token"}})

    assert request_cloud_id_token("sid-1", timeout=5) == "fresh-id-token"
    assert written[0]["method"] == CLOUD_ID_TOKEN_METHOD == "aro.cloud.id_token"
    assert written[0]["params"] == {"session_id": "sid-1"}


def test_signed_out_or_unanswered_yields_no_token(written):
    _answer_when_sent(written, {"error": {"code": 4401, "message": "Sign in to Aro Cloud"}})
    assert request_cloud_id_token("sid-2", timeout=5) is None

    written.clear()
    assert request_cloud_id_token("sid-3", timeout=0) is None
