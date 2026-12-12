from concurrent.futures import ThreadPoolExecutor
from queue import Queue

import pytest

from tui_gateway.provider_key_pipe import ProviderKeyPipe, ProviderKeyUnavailable


def test_provider_key_lookup_is_correlated_and_bound_to_launch_home(tmp_path):
    a = tmp_path / "a"
    b = tmp_path / "b"
    a.mkdir()
    b.mkdir()
    frames = Queue()
    pipe = ProviderKeyPipe(a, lambda frame: frames.put(frame) is None)
    with ThreadPoolExecutor() as pool:
        foreign = pool.submit(pipe.request, "OPENAI_API_KEY", b)
        with pytest.raises(ProviderKeyUnavailable, match="launch profile"):
            foreign.result(timeout=2)
        assert frames.empty()
        for synthetic in ("fixture-a-first", "fixture-a-after-b"):
            result = pool.submit(pipe.request, "OPENAI_API_KEY", a)
            request = frames.get(timeout=2)
            assert request["params"] == {"slot": "OPENAI_API_KEY"}
            assert pipe.consume({"jsonrpc": "2.0", "id": "aro-key:stale", "result": "not-the-key"})
            assert pipe.consume({"jsonrpc": "2.0", "id": request["id"], "result": synthetic})
            assert result.result(timeout=2) == synthetic


def test_invalid_results_and_shutdown_fail_closed(tmp_path):
    frames = Queue()
    pipe = ProviderKeyPipe(tmp_path, lambda frame: frames.put(frame) is None)
    with ThreadPoolExecutor() as pool:
        lookup = pool.submit(pipe.request, "OPENAI_API_KEY", tmp_path)
        frame = frames.get(timeout=2)
        assert pipe.consume({"jsonrpc": "2.0", "id": frame["id"], "result": "too-big" * 2000})
        with pytest.raises(ProviderKeyUnavailable, match="unavailable"):
            lookup.result(timeout=2)
        pending = pool.submit(pipe.request, "OPENAI_API_KEY", tmp_path)
        request = frames.get(timeout=2)
        pipe.close()
        assert pipe.consume({"jsonrpc": "2.0", "id": request["id"], "result": "too-late"})
        for future in (pending, pool.submit(pipe.request, "OPENAI_API_KEY", tmp_path)):
            with pytest.raises(ProviderKeyUnavailable, match="unavailable"):
                future.result(timeout=2)
