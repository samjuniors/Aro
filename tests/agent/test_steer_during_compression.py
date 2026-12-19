"""CW-9: a /steer survives context compression exactly once, with strict role alternation.

Codex CLI 0.177 (2026-12-11) fixed steer messages lost or duplicated around compaction. These pin
the same contract on Aro's real path (``AIAgent._compress_context`` + the tool-batch drain):

- a steer queued *while* compression runs is delivered once, after the next tool batch;
- a steer already delivered and then summarized away comes back once as the live anchor.
"""

from __future__ import annotations

import os
import threading
from unittest.mock import MagicMock, patch

from agent.context_compressor import SUMMARY_PREFIX
from agent.prompt_builder import STEER_MARKER_OPEN, steer_user_row
from hermes_state import SessionDB

STEER = "Stop the audit; fix the login bug instead."


def _agent(tmp_path, compress):
    db = SessionDB(db_path=tmp_path / "state.db")
    db.create_session("steer-compress", source="test")
    with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}):
        from run_agent import AIAgent

        agent = AIAgent(
            api_key="test-key", base_url="https://openrouter.ai/api/v1", model="test/model",
            quiet_mode=True, session_db=db, session_id="steer-compress",
            skip_context_files=True, skip_memory=True,
        )
    compressor = MagicMock()
    compressor.compress.side_effect = compress
    compressor.compression_count = 1
    compressor.last_prompt_tokens = compressor.last_completion_tokens = 0
    compressor._last_summary_error = None
    compressor._last_compress_aborted = False
    compressor._last_aux_model_failure_model = compressor._last_aux_model_failure_error = None
    agent.context_compressor = compressor
    agent._compression_feasibility_checked = True  # stub compressor: no aux-model probe
    return agent


def _summary() -> dict:
    return {"role": "user", "content": f"{SUMMARY_PREFIX}\n\nEarlier work summarized."}


def _tool_turn(idx: int) -> list[dict]:
    return [
        {"role": "assistant", "content": "", "tool_calls": [
            {"id": f"c{idx}", "type": "function", "function": {"name": "terminal", "arguments": "{}"}}]},
        {"role": "tool", "tool_call_id": f"c{idx}", "content": f"output {idx} " + "x" * 4000},
    ]


def _steer_count(messages: list[dict]) -> int:
    return sum(STEER in str(m.get("content")) for m in messages)


def _assert_alternation(messages: list[dict]) -> None:
    roles = [m.get("role") for m in messages]
    for left, right in zip(roles, roles[1:]):
        assert not (left == right and left in ("user", "assistant")), roles


def test_steer_queued_during_compression_is_delivered_once_after_next_batch(tmp_path):
    agent_box = {}

    def compress_while_user_steers(messages, *_a, **_kw):
        # The user types while the summary call is in flight (another thread, as in the gateway/TUI).
        t = threading.Thread(target=agent_box["agent"].steer, args=(STEER,))
        t.start()
        t.join()
        return [_summary(), *messages[-2:]]

    agent = agent_box["agent"] = _agent(tmp_path, compress_while_user_steers)
    messages = [{"role": "user", "content": "Audit the auth module."}]
    for i in range(6):
        messages += _tool_turn(i)

    compressed, _ = agent._compress_context(messages, "sys", approx_tokens=120_000)
    assert len(compressed) < len(messages)  # compression really committed
    assert _steer_count(compressed) == 0  # not smeared into the compacted transcript

    compressed += _tool_turn(99)
    agent._apply_pending_steer_to_tool_results(compressed, 1)
    agent._apply_pending_steer_to_tool_results(compressed, 1)  # a second drain must not replay it

    assert _steer_count(compressed) == 1
    assert compressed[-1]["role"] == "user" and STEER_MARKER_OPEN in compressed[-1]["content"]
    assert agent._drain_pending_steer() is None
    _assert_alternation(compressed)


def test_delivered_steer_summarized_away_returns_once_as_anchor(tmp_path):
    def summarize_everything_but_last_batch(messages, *_a, **_kw):
        return [_summary(), *messages[-2:]]

    agent = _agent(tmp_path, summarize_everything_but_last_batch)
    messages = [{"role": "user", "content": "Audit the auth module."}, *_tool_turn(0), steer_user_row(STEER)]
    for i in range(1, 6):
        messages += _tool_turn(i)

    compressed, _ = agent._compress_context(messages, "sys", approx_tokens=120_000)

    assert len(compressed) < len(messages)  # compression really committed
    assert _steer_count(compressed) == 1
    assert not any("Audit the auth module." == m.get("content") for m in compressed)  # newest intent wins
    _assert_alternation(compressed)
