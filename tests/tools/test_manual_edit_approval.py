"""approvals.mode: manual asks before file edits (with a diff) only when a person can answer."""

import pytest

import tools.approval as approval
from tools.file_tools_write_guards import _check_manual_edit_approval, edit_preview


def _boom():
    raise AssertionError("preview must not be built when the gate does not ask")


@pytest.fixture
def gate(monkeypatch):
    calls = []
    verdict = {"approved": True}
    monkeypatch.setattr("tools.approval_context._get_approval_mode", lambda: "manual")
    monkeypatch.setattr(approval, "_presence", lambda *_a: (None, False, True, False))
    monkeypatch.setattr(approval, "_unattended_contexts", lambda: [])
    monkeypatch.setattr(approval, "_run_approval_gate", lambda **kw: calls.append(kw) or verdict)
    return calls, verdict


def test_edit_preview_is_a_unified_diff():
    diff = edit_preview("src/a.py", "x = 1\n", "x = 2\n")
    assert "--- a/src/a.py" in diff and "-x = 1" in diff and "+x = 2" in diff
    assert edit_preview("a", "same", "same") == ""


def test_asks_with_the_diff_in_manual_mode(gate):
    calls, _ = gate
    assert _check_manual_edit_approval(["src/a.py"], lambda: "DIFF") is None
    assert calls[0]["display_target"] == "DIFF" and calls[0]["pattern_key"] == "file_edit"


def test_denial_blocks_the_edit(gate):
    _, verdict = gate
    verdict.update(approved=False, message="BLOCKED: no")
    assert _check_manual_edit_approval(["src/a.py"], lambda: "DIFF") == "BLOCKED: no"


@pytest.mark.parametrize("mode", ["accept_edits", "smart", "off", "plan"])
def test_other_modes_do_not_ask(gate, monkeypatch, mode):
    monkeypatch.setattr("tools.approval_context._get_approval_mode", lambda: mode)
    assert _check_manual_edit_approval(["src/a.py"], _boom) is None
    assert gate[0] == []


def test_no_person_present_does_not_ask(gate, monkeypatch):
    monkeypatch.setattr(approval, "_presence", lambda *_a: (None, False, False, False))
    assert _check_manual_edit_approval(["src/a.py"], _boom) is None
    monkeypatch.setattr(approval, "_presence", lambda *_a: (None, False, True, False))
    monkeypatch.setattr(approval, "_unattended_contexts", lambda: ["cron"])
    assert _check_manual_edit_approval(["src/a.py"], _boom) is None
    assert gate[0] == []
