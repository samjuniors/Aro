"""diagnostics.share_nous is retired: OLYQA never uploads user diagnostics to Nous Research.

The method stays registered as a refusal so older desktop builds render an inline error
instead of an unknown-method failure.
"""

from __future__ import annotations

import urllib.request

from tui_gateway import server


def test_share_nous_refuses_without_network(monkeypatch):
    def _no_network(*_a, **_k):
        raise AssertionError("diagnostics must not be uploaded")

    monkeypatch.setattr(urllib.request, "urlopen", _no_network)
    fn = server._methods.get("diagnostics.share_nous")
    assert fn is not None
    result = fn("r1", {"error_context": "boom"})["result"]
    assert result["ok"] is False
    assert "olyqa debug share --local" in result["error"]
    assert "samjuniors/OLYQA/issues" in result["error"]
