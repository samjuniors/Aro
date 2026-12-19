"""/goal token cap (CW-12): spend is read from the real SessionDB counters, survives
compression rotation without double counting, and pauses the goal between turns."""

from __future__ import annotations

from unittest.mock import patch

import pytest


@pytest.fixture
def hermes_home(tmp_path, monkeypatch):
    from pathlib import Path

    home = tmp_path / ".hermes"
    home.mkdir()
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("HERMES_HOME", str(home))
    from aro_cli import goals

    goals._DB_CACHE.clear()
    yield home
    goals._DB_CACHE.clear()


def _spend(sid: str, tokens: int) -> None:
    from aro_cli import goals

    goals._get_session_db().update_token_counts(sid, input_tokens=tokens)


def test_cap_counts_session_spend_across_compression_and_pauses(hermes_home):
    from aro_cli import goals
    from aro_cli.goals import GoalManager, migrate_goal_to_session

    _spend("parent", 50_000)  # chat before the goal: not goal spend
    mgr = GoalManager(session_id="parent", default_max_turns=20)
    mgr.set("ship it", max_tokens=100_000)

    with patch.object(goals, "judge_goal", return_value=("continue", "not yet", False, None, False)):
        _spend("parent", 30_000)
        assert mgr.evaluate_after_turn("step 1")["should_continue"] is True
        assert mgr.state.tokens_used == 30_000

        # Compression mid-turn: 10k lands on the parent, then the goal moves to the child.
        _spend("parent", 10_000)
        assert migrate_goal_to_session("parent", "child")
        _spend("child", 20_000)
        child = GoalManager(session_id="child", default_max_turns=20)
        assert child.evaluate_after_turn("step 2")["should_continue"] is True
        assert child.state.tokens_used == 60_000

        _spend("child", 45_000)
        decision = child.evaluate_after_turn("step 3")

    assert decision["should_continue"] is False and decision["status"] == "paused"
    assert child.state.tokens_used == 105_000
    assert "105k/100k tokens" in child.status_line()
    # Still paused for a fresh manager (as after /resume); only an explicit resume restarts it.
    assert GoalManager(session_id="child").is_active() is False
    child.resume()
    assert child.is_active() and child.state.tokens_used == 0


def test_goal_cap_command_and_goal_text_starting_with_cap(hermes_home):
    from aro_cli.goal_command import dispatch_goal_command
    from aro_cli.goals import GoalManager

    mgr = GoalManager(session_id="s1", default_max_turns=20)
    assert "no active goal" in dispatch_goal_command(mgr, "cap 200k", authorize_gate=lambda: None).output

    dispatch_goal_command(mgr, "cap the retries at three", authorize_gate=lambda: None)
    assert mgr.state.goal == "cap the retries at three" and mgr.state.max_tokens == 0

    dispatch_goal_command(mgr, "cap 1.5m", authorize_gate=lambda: None)
    assert mgr.state.max_tokens == 1_500_000 and mgr.state.goal == "cap the retries at three"
    dispatch_goal_command(mgr, "cap off", authorize_gate=lambda: None)
    assert mgr.state.max_tokens == 0


def test_mistyped_cap_is_an_error_not_a_new_goal(hermes_home):
    from aro_cli.goal_command import dispatch_goal_command
    from aro_cli.goals import GoalManager

    mgr = GoalManager(session_id="s2", default_max_turns=20)
    dispatch_goal_command(mgr, "ship the login page", authorize_gate=lambda: None)
    for typo in ("cap 200 k", "cap 2e5", "cap"):
        result = dispatch_goal_command(mgr, typo, authorize_gate=lambda: None)
        assert result.error and result.output.startswith("/goal cap:")
        assert mgr.state.goal == "ship the login page"
