"""Unit acceptance for OLYQA direct-stdio Skills Hub install action lifecycle.

No real network access, installations, profiles, or credentials are touched.
The job pool is replaced with a synchronous/queued test stub; the installer
remains a mock. Windows packaging still requires separate end-to-end QA.
"""
from __future__ import annotations

from types import SimpleNamespace
from concurrent.futures import Future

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
        return Future()


def _isolate(monkeypatch, tmp_path, owner="profile-a"):
    target = tmp_path / owner
    target.mkdir(parents=True, exist_ok=True)
    profile = [str(target.resolve())]
    monkeypatch.setattr(actions, "_jobs", {})
    monkeypatch.setattr(actions, "_futures", {})
    monkeypatch.setattr(actions, "_owner", lambda: profile[0])
    return profile


def test_completed_install_has_real_exit_code_and_lockfile_evidence(monkeypatch, tmp_path):
    profile = _isolate(monkeypatch, tmp_path)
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

    (tmp_path / "profile-b").mkdir()
    profile[0] = str((tmp_path / "profile-b").resolve())
    with pytest.raises(LookupError):
        actions.action_status(started["name"])


def test_printed_success_without_lockfile_evidence_is_failure(monkeypatch, tmp_path):
    _isolate(monkeypatch, tmp_path)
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


def test_profile_owned_queue_refuses_second_install_and_foreign_status(monkeypatch, tmp_path):
    profile = _isolate(monkeypatch, tmp_path)
    pool = QueuedPool()
    monkeypatch.setattr(actions, "_pool", pool)

    first = actions.start_install("official/development/reviewer")
    assert actions.action_status(first["name"])["running"] is True

    with pytest.raises(RuntimeError, match="already running"):
        actions.start_install("official/development/other")

    (tmp_path / "profile-b").mkdir()
    profile[0] = str((tmp_path / "profile-b").resolve())
    with pytest.raises(LookupError):
        actions.action_status(first["name"])
    second = actions.start_install("official/development/other")
    assert second["name"] != first["name"]


@pytest.mark.parametrize("invalid", ["", "single", "a" * 2049, None, 17])
def test_rejects_non_identifier_install_requests(monkeypatch, tmp_path, invalid):
    _isolate(monkeypatch, tmp_path)
    monkeypatch.setattr(actions, "_pool", QueuedPool())
    with pytest.raises(ValueError):
        actions.start_install(invalid)
    assert actions._jobs == {}


def test_status_refuses_unknown_actions(monkeypatch, tmp_path):
    _isolate(monkeypatch, tmp_path)
    with pytest.raises(LookupError):
        actions.action_status("unknown")


def test_terminal_receipt_survives_worker_restart_and_recovery_is_fail_closed(monkeypatch, tmp_path):
    profile = _isolate(monkeypatch, tmp_path)
    from tools import aro_skill_job_receipts as receipts

    job = {
        "name": "aro-skills-install-0123456789abcdefabcd", "kind": "install",
        "identifier": "official/reviewer", "running": False, "phase": "done",
        "exit_code": 0, "lines": ["Verified installed"], "created_epoch": 12,
        "finished_epoch": 13,
    }
    receipts.save(profile[0], job)
    assert actions.action_status(job["name"])["exit_code"] == 0

    # Worker died during another job: never fabricate a terminal success.
    interrupted = dict(job, name="aro-skills-install-0123456789abcdefabce",
                       running=True, exit_code=None, phase="running")
    receipts.save(profile[0], interrupted)
    result = actions.action_status(interrupted["name"])
    assert result["running"] is False
    assert result["exit_code"] == 1
    assert any("Completion is unknown" in line for line in result["lines"])
    assert receipts.load(profile[0], interrupted["name"])["phase"] == "interrupted"


def test_cancel_pending_job_is_atomic_and_never_executes_install(monkeypatch, tmp_path):
    _isolate(monkeypatch, tmp_path)
    pool = QueuedPool()
    monkeypatch.setattr(actions, "_pool", pool)
    started = actions.start_install("official/development/reviewer")
    future = actions._futures[started["name"]]
    assert future.cancelled() is False

    result = actions.cancel_queued(started["name"])
    assert result == {"ok": True, "canceled": True, "name": started["name"]}
    assert future.cancelled() is True
    status = actions.action_status(started["name"])
    assert status["exit_code"] == 130
    assert status["running"] is False

    # A new worker can read the cancellation receipt without touching installer.
    actions._jobs.clear()
    assert actions.action_status(started["name"])["exit_code"] == 130


def test_cannot_cancel_started_installer_or_access_foreign_job(monkeypatch, tmp_path):
    profile = _isolate(monkeypatch, tmp_path)
    monkeypatch.setattr(actions, "_pool", QueuedPool())
    started = actions.start_install("official/development/reviewer")
    actions._jobs[started["name"]]["phase"] = "running"
    result = actions.cancel_queued(started["name"])
    assert result["ok"] is False
    assert result["canceled"] is False
    assert "unsafe" in result["reason"]
    assert actions.action_status(started["name"])["running"] is True

    (tmp_path / "profile-b").mkdir()
    profile[0] = str((tmp_path / "profile-b").resolve())
    with pytest.raises(LookupError):
        actions.cancel_queued(started["name"])


def test_durable_receipt_does_not_follow_symlink_or_accept_bad_job_ids(tmp_path):
    from tools import aro_skill_job_receipts as receipts

    owner = tmp_path / "profile"
    owner.mkdir()
    with pytest.raises(ValueError):
        receipts.load(str(owner), "../../another-profile")
    outside = tmp_path / "outside"
    outside.mkdir()
    hub = owner / "skills" / ".hub"
    hub.mkdir(parents=True)
    alias = hub / "aro-actions"
    try:
        alias.symlink_to(outside, target_is_directory=True)
    except OSError:
        pytest.skip("symlink creation not permitted on this host")
    with pytest.raises(RuntimeError, match="redirected"):
        receipts.save(str(owner), {
            "name": "aro-skills-install-0123456789abcdefabcd",
            "running": True, "phase": "queued", "exit_code": None,
            "lines": [],
        })
    assert list(outside.iterdir()) == []


def test_corrupted_receipt_is_error_not_false_success(tmp_path):
    from tools import aro_skill_job_receipts as receipts

    owner = tmp_path / "profile"
    owner.mkdir()
    name = "aro-skills-install-0123456789abcdefabcd"
    receipts.save(str(owner), {
        "name": name, "running": False, "phase": "done", "exit_code": 0,
        "lines": [], "created_epoch": 1,
    })
    path = owner / "skills" / ".hub" / "aro-actions" / (name + ".json")
    path.write_text("{not valid json", encoding="utf-8")
    with pytest.raises(RuntimeError, match="unreadable"):
        receipts.load(str(owner), name)


def test_confirmed_uninstall_job_tracks_receipt_and_profile_status(monkeypatch, tmp_path):
    profile = _isolate(monkeypatch, tmp_path)
    monkeypatch.setattr(actions, "_pool", ImmediatePool())
    from tools import aro_desktop_skill_mutations as mutations

    def fake_consume(token, confirmed):
        assert token == "one-time-plan" and confirmed is True
        return {
            "kind": "uninstall", "identifier": "official/development/reviewer",
            "owner": profile[0], "name": "reviewer", "signature": "sha256:confirmed",
        }

    def fake_execute(plan, writer):
        assert plan["owner"] == profile[0]
        writer.write("OLYQA: original skill archived and verified.\n")

    monkeypatch.setattr(mutations, "consume", fake_consume)
    monkeypatch.setattr(mutations, "execute", fake_execute)

    started = actions.start_confirmed_mutation("one-time-plan", True)
    assert started["name"].startswith("aro-skills-uninstall-")
    done = actions.action_status(started["name"])
    assert done["running"] is False
    assert done["exit_code"] == 0
    assert any("archived" in line for line in done["lines"])

    from tools import aro_skill_job_receipts as receipts
    saved = receipts.load(profile[0], started["name"])
    assert saved["kind"] == "uninstall" and saved["exit_code"] == 0


def test_native_update_mutation_cannot_be_cancelled_after_it_starts(monkeypatch, tmp_path):
    profile = _isolate(monkeypatch, tmp_path)
    monkeypatch.setattr(actions, "_pool", QueuedPool())
    from tools import aro_desktop_skill_mutations as mutations
    monkeypatch.setattr(mutations, "consume", lambda token, confirmed: {
        "kind": "update", "identifier": "official/development/reviewer",
        "owner": profile[0], "name": "reviewer",
    })
    started = actions.start_confirmed_mutation("one-time-plan", True)
    assert started["name"].startswith("aro-skills-update-")
    actions._jobs[started["name"]]["phase"] = "running"
    result = actions.cancel_queued(started["name"])
    assert result["ok"] is False
    assert "unsafe" in result["reason"]


def test_confirmed_change_does_not_report_success_after_exception(monkeypatch, tmp_path):
    profile = _isolate(monkeypatch, tmp_path)
    monkeypatch.setattr(actions, "_pool", ImmediatePool())
    from tools import aro_desktop_skill_mutations as mutations

    monkeypatch.setattr(mutations, "consume", lambda token, confirmed: {
        "kind": "update", "identifier": "official/development/reviewer",
        "owner": profile[0], "name": "reviewer",
    })
    def fail(plan, writer):
        raise RuntimeError("Safe archive backup could not be made")

    monkeypatch.setattr(mutations, "execute", fail)
    started = actions.start_confirmed_mutation("one-time-plan", True)
    result = actions.action_status(started["name"])
    assert result["exit_code"] == 1
    assert any("backup could not be made" in line for line in result["lines"])
