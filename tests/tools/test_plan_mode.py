"""Plan mode (approvals.mode: plan): read-only tools run, everything else is refused at dispatch."""

import json

import pytest

from model_tools import handle_function_call
from tools.plan_mode import is_plan_file, plan_mode_block, plan_mode_turn_note


@pytest.mark.parametrize("path,ok", [
    (".aro/plans/2026-12-14_120000-x.md", True),
    (".hermes/plans/legacy.md", True),
    (".other/plans/a.md", False),
    ("/repo/.hermes/plans/a.MD", True),
    ("C:\\repo\\.hermes\\plans\\a.md", True),
    (".hermes/plans/a.py", False),
    (".hermes/plans/sub/a.md", False),
    (".hermes/plans/../../src/a.md", False),
    ("src/a.md", False),
    ("", False),
    (None, False),
])
def test_is_plan_file(path, ok):
    assert is_plan_file(path) is ok


def test_block_only_in_plan_mode():
    assert plan_mode_block("terminal", {"command": "rm -rf x"}, "manual") is None
    assert plan_mode_block("terminal", {"command": "ls"}, "plan")
    assert plan_mode_block("write_file", {"path": "src/a.py"}, "plan")
    assert plan_mode_block("some_plugin_tool", {}, "plan")  # allowlist: unknown tools are refused
    assert plan_mode_block("read_file", {"path": "src/a.py"}, "plan") is None
    assert plan_mode_block("write_file", {"path": ".aro/plans/p.md"}, "plan") is None
    assert plan_mode_block("patch", {"path": ".hermes/plans/p.md"}, "plan") is None


def test_turn_note_only_in_plan_mode():
    assert plan_mode_turn_note("manual") == ""
    assert "PLAN MODE" in plan_mode_turn_note("plan")


def test_dispatch_refuses_writes_in_plan_mode(monkeypatch):
    monkeypatch.setattr("tools.approval_context._get_approval_mode", lambda: "plan")
    monkeypatch.setattr("hermes_cli.plugins.invoke_hook", lambda *_a, **_k: [])
    monkeypatch.setattr(
        "model_tools.registry.dispatch",
        lambda *_a, **_k: (_ for _ in ()).throw(AssertionError("plan mode must not dispatch a write")),
    )
    result = json.loads(handle_function_call("write_file", {"path": "src/a.py", "content": "x"}, task_id="t1"))
    assert "Plan mode is on" in result["error"]


@pytest.mark.parametrize("tool", ["delegate_task", "memory", "setup_mcp"])
def test_inline_tools_refused_in_plan_mode(monkeypatch, tool):
    # Inline executors skip handle_function_call; every agent path runs the pre-tool-call hooks.
    from aro_cli.plugins import _dispatch_pre_tool_call_hooks

    monkeypatch.setattr("tools.approval_context._get_approval_mode", lambda: "plan")
    block, args = _dispatch_pre_tool_call_hooks(tool, {"goal": "x"})
    assert block and "Plan mode is on" in block
    assert args is None
