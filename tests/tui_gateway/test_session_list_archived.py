"""Tests: ``session.list`` archived filter and ``last_active`` rows.

Why: the OLYQA desktop's native direct-stdio transport serves the sidebar and
the archived-sessions settings page from ``session.list`` (there is no REST
server). Archived rows must be reachable on request and stay out of the
default listing, and rows carry ``last_active`` so the client never has to
approximate it from ``started_at``.
"""

from __future__ import annotations

import pytest

import tui_gateway.server as srv


@pytest.fixture
def db(tmp_path, monkeypatch):
    from hermes_state import SessionDB

    home = tmp_path / ".hermes"
    home.mkdir()
    monkeypatch.setenv("HERMES_HOME", str(home))
    handle = SessionDB(db_path=home / "state.db")
    for sid, ts, archived in (("live", 1000, False), ("old", 2000, True)):
        handle.create_session(sid, "desktop")
        handle.append_message(sid, "user", f"{sid} message", timestamp=ts)
        if archived:
            with handle._lock:
                handle._conn.execute("UPDATE sessions SET archived = 1 WHERE id = ?", (sid,))
    monkeypatch.setattr(srv, "_get_db", lambda: handle)
    yield handle
    handle.close()


def _ids(params):
    envelope = srv._methods["session.list"](1, params)
    return {row["id"]: row for row in envelope["result"]["sessions"]}


def test_archived_rows_are_excluded_by_default_and_reachable_on_request(db):
    assert set(_ids({})) == {"live"}
    assert set(_ids({"archived": "include"})) == {"live", "old"}
    only = _ids({"archived": "only"})
    assert set(only) == {"old"}
    assert only["old"]["archived"] is True


def test_rows_report_last_active_and_reject_unknown_archived_mode(db):
    row = _ids({})["live"]
    # last_active is the newest message's time (the fixture's message is at ts=1000).
    assert row["last_active"] == 1000
    assert "error" in srv._methods["session.list"](1, {"archived": "bogus"})


def test_rows_carry_the_session_folder(db):
    """Without ``cwd`` the desktop sidebar and composer show a project chat with no folder."""
    with db._lock:
        db._conn.execute("UPDATE sessions SET cwd = ?, git_repo_root = ? WHERE id = 'live'",
                         ("/work/hi", "/work/hi"))
    row = _ids({})["live"]
    assert (row["cwd"], row["git_repo_root"]) == ("/work/hi", "/work/hi")
    assert "git_branch" not in row
