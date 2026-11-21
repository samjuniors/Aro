"""Unit acceptance for Aro direct-stdio Skills Hub install action lifecycle.

No real network access, installations, profiles, or credentials are touched.
The job pool is replaced with a synchronous/queued test stub; the installer
remains a mock. Windows packaging still requires separate end-to-end QA.
"""
from __future__ import annotations

from types import SimpleNamespace

import pytest

from tools import aro_desktop_skill_actions as actions


class ImmediatePool:
    def submit(self, fn):
        fn()
        return SimpleNamespace(done=lambda: True)


class QueuedPool:
    def __init__(self):
        self.tasks = []

    def submit(self, fn):
        self.tasks.append(fn)
        return SimpleNamespace(done=lambda: False)


def _isolate(monkeypatch, owner="profile-a"):
    profile = [owner]
    monkeypatch.setattr(actions, "_jobs", {})
    monkeypatch.setattr(actions, "_owner", lambda: profile[0])
    return profile


def test_completed_install_has_real_exit_code_and_lockfile_evidence(monkeypatch):
    profile = _isolate(monkeypatch)
    monkeypatch.setattr(actions, "_pool", ImmediatePool())

    from tools import skills_hub
    from aro_cli import skills_hub as command
    installed = []

    class Lock:
        def list_installed(self):
            return list(installed)

    monkeypatch.setattr(skills_hub, "HubLockFile", Lock)

    def install(identifier, **kwargs):
        assert identifier == "official/development/reviewer"
        assert kwargs["force"] is False
        assert kwargs["skip_confirm"] is True
        assert kwargs["source_id"] == "official"
        kwargs["console"].print("Installed successfully")
        installed.append({"identifier": identifier, "name": "reviewer"})

    monkeypatch.setattr(command, "do_install", install)

    started = actions.start_install("official/development/reviewer")
    assert started["ok"] is True
    assert started["name"].startswith("aro-skills-install-")
    done = actions.action_status(started["name"], lines=100)
    assert done["name"] == started["name"]
    assert done["running"] is False
    assert done["exit_code"] == 0
    assert any("installation confirmed" in line for line in done["lines"])

    profile[0] = "profile-b"
    with pytest.raises(LookupError):
        actions.action_status(started["name"])


def test_printed_success_without_lockfile_evidence_is_failure(monkeypatch):
    _isolate(monkeypatch)
    monkeypatch.setattr(actions, "_pool", ImmediatePool())
    from tools import skills_hub
    from aro_cli import skills_hub as command

    class EmptyLock:
        def list_installed(self):
            return []

    monkeypatch.setattr(skills_hub, "HubLockFile", EmptyLock)
    monkeypatch.setattr(command, "do_install", lambda identifier, **kwargs:
                        kwargs["console"].print("Installed successfully!"))

    started = actions.start_install("official/development/reviewer")
    done = actions.action_status(started["name"])
    assert done["exit_code"] == 1
    assert done["running"] is False
    assert any("not recorded" in line for line in done["lines"])


def test_profile_owned_queue_refuses_second_install_and_foreign_status(monkeypatch):
    profile = _isolate(monkeypatch)
    pool = QueuedPool()
    monkeypatch.setattr(actions, "_pool", pool)

    first = actions.start_install("official/development/reviewer")
    assert actions.action_status(first["name"])["running"] is True

    with pytest.raises(RuntimeError, match="already running"):
        actions.start_install("official/development/other")

    profile[0] = "profile-b"
    with pytest.raises(LookupError):
        actions.action_status(first["name"])
    second = actions.start_install("official/development/other")
    assert second["name"] != first["name"]


@pytest.mark.parametrize("invalid", ["", "single", "a" * 2049, None, 17])
def test_rejects_non_identifier_install_requests(monkeypatch, invalid):
    _isolate(monkeypatch)
    monkeypatch.setattr(actions, "_pool", QueuedPool())
    with pytest.raises(ValueError):
        actions.start_install(invalid)
    assert actions._jobs == {}


def test_status_refuses_unknown_actions(monkeypatch):
    _isolate(monkeypatch)
    with pytest.raises(LookupError):
        actions.action_status("unknown")
