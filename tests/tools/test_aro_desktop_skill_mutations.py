"""Offline safety acceptance for OLYQA native single-skill Hub mutations.

No remote registry, real profile, or user skill is modified. All code paths
operate inside pytest's temporary profile directory with fake Hub state.
"""
from __future__ import annotations

import contextlib
from types import SimpleNamespace as NS

import pytest

from tools import aro_desktop_skill_mutations as m
from tools.skills_guard import content_hash


@pytest.fixture
def profile(monkeypatch, tmp_path):
    home = tmp_path / "profile-a"
    skills = home / "skills"
    target = skills / "development" / "reviewer"
    target.mkdir(parents=True)
    (target / "SKILL.md").write_text("---\nname: reviewer\n---\nOld content.\n", encoding="utf-8")
    original = {
        "identifier": "official/development/reviewer", "source": "official",
        "trust_level": "builtin", "content_hash": content_hash(target),
        "install_path": "development/reviewer",
    }
    state = {"installed": {"reviewer": original.copy()}}
    from tools import skills_hub

    class FakeLock:
        def get_installed(self, name):
            return state["installed"].get(name)

        def list_installed(self):
            return [{"name": name, **entry} for name, entry in state["installed"].items()]

        def record_install(self, **kwargs):
            state["installed"][kwargs["name"]] = {
                "identifier": kwargs["identifier"],
                "source": kwargs["source"],
                "trust_level": kwargs["trust_level"],
                "content_hash": kwargs["skill_hash"],
                "install_path": kwargs["install_path"],
                "metadata": kwargs.get("metadata") or {},
            }

        def record_uninstall(self, name):
            state["installed"].pop(name, None)

        def load(self):
            return {"installed": dict(state["installed"])}

        def save(self, data):
            state["installed"] = dict(data["installed"])

    monkeypatch.setattr(skills_hub, "HubLockFile", FakeLock)
    monkeypatch.setattr(skills_hub, "_skills_dir", lambda: skills)
    monkeypatch.setattr(skills_hub, "append_audit_log", lambda *args, **kwargs: None)
    monkeypatch.setattr(m, "_home", lambda: str(home.resolve()))
    monkeypatch.setattr(m, "_plans", {})
    return NS(home=home, skills=skills, target=target, state=state, original=original)


class Writer:
    def __init__(self):
        self.lines = []

    def write(self, value):
        self.lines.append(value)
        return len(value)


def test_plan_is_scoped_expires_and_single_use(monkeypatch, profile):
    plan = m.prepare("uninstall", "reviewer")
    assert plan["kind"] == "uninstall"
    assert plan["identifier"] == profile.original["identifier"]
    assert plan["local_edits"] is False
    assert plan["requires_confirmation"] is True
    with pytest.raises(ValueError, match="Explicit confirmation"):
        m.consume(plan["token"], False)
    accepted = m.consume(plan["token"], True)
    assert accepted["name"] == "reviewer"
    with pytest.raises(ValueError, match="expired"):
        m.consume(plan["token"], True)

    plan = m.prepare("update", "reviewer")
    payload = m.consume(plan["token"], True)
    assert payload["owner"] == str(profile.home.resolve())
    with pytest.raises(ValueError, match="expired"):
        m.consume(plan["token"], True)


def test_plan_rejects_unknown_and_locally_edited_skills(profile):
    with pytest.raises(ValueError, match="Only installed"):
        m.prepare("uninstall", "not-installed")
    profile.target.joinpath("SKILL.md").write_text("Locally modified", encoding="utf-8")
    with pytest.raises(ValueError, match="local changes"):
        m.prepare("uninstall", "reviewer")
    with pytest.raises(ValueError, match="local changes"):
        m.prepare("update", "reviewer")


def test_unauthorized_profile_cannot_consume_another_confirmation(monkeypatch, profile, tmp_path):
    plan = m.prepare("uninstall", "reviewer")
    other = tmp_path / "profile-b"
    other.mkdir()
    monkeypatch.setattr(m, "_home", lambda: str(other.resolve()))
    with pytest.raises(ValueError, match="belongs to another profile"):
        m.consume(plan["token"], True)
    assert profile.target.is_dir()


def test_uninstall_retains_original_copy_and_removes_only_lock_row(profile):
    plan = m.prepare("uninstall", "reviewer")
    confirmed = m.consume(plan["token"], True)
    writer = Writer()
    m.execute(confirmed, writer)

    assert not profile.target.exists()
    assert "reviewer" not in profile.state["installed"]
    backups = list((profile.skills / ".hub" / "aro-backups").iterdir())
    assert len(backups) == 1
    assert "Old content" in (backups[0] / "SKILL.md").read_text(encoding="utf-8")
    assert "uninstalled" in "".join(writer.lines).lower()


def test_preflight_hash_change_between_review_and_commit_aborts_without_backup(profile):
    plan = m.prepare("uninstall", "reviewer")
    confirmed = m.consume(plan["token"], True)
    profile.target.joinpath("SKILL.md").write_text("Changed after approval.", encoding="utf-8")
    with pytest.raises(ValueError, match="local changes"):
        m.execute(confirmed, Writer())
    assert profile.target.is_dir()
    assert "reviewer" in profile.state["installed"]
    assert not (profile.skills / ".hub" / "aro-backups").exists()


def test_uninstall_does_not_remove_locally_symlinked_files(profile, tmp_path):
    outside = tmp_path / "outside.txt"
    outside.write_text("outside", encoding="utf-8")
    linked = profile.target / "linked.txt"
    try:
        linked.symlink_to(outside)
    except OSError:
        pytest.skip("Symlinks not permitted on this machine")
    with pytest.raises(ValueError, match="symlink"):
        m.prepare("uninstall", "reviewer")
    assert outside.read_text(encoding="utf-8") == "outside"


def _mock_update(monkeypatch, profile, new_text):
    from tools import skills_hub, skills_hub_search, skills_guard
    from tools.skills_hub_models import SkillBundle

    quarantine = profile.skills / ".hub" / "quarantine"
    quarantine.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(skills_hub, "_quarantine_dir", lambda: quarantine)
    monkeypatch.setattr(skills_hub, "ensure_hub_dirs", lambda: None)
    monkeypatch.setattr(skills_hub, "skills_hub_http_session", contextlib.nullcontext)

    bundle = SkillBundle(
        name="reviewer", files={"SKILL.md": new_text},
        source="official", identifier="official/development/reviewer",
        trust_level="builtin",
    )

    class Source:
        def source_id(self):
            return "official"

        def inspect(self, identifier):
            return NS(identifier=identifier)

        def fetch(self, identifier):
            return bundle

    monkeypatch.setattr(skills_hub_search, "create_source_router", lambda: [Source()])
    monkeypatch.setattr(skills_guard, "scan_skill", lambda *args, **kwargs: NS())
    monkeypatch.setattr(skills_guard, "should_allow_install", lambda scan, force=False: (True, "allowed"))
    return bundle


def test_update_only_uses_scanned_origin_and_preserves_previous_version(monkeypatch, profile):
    new_text = "---\nname: reviewer\n---\nNew original-source content.\n"
    _mock_update(monkeypatch, profile, new_text)
    from tools import skills_hub_install
    performed = []

    def fake_install(quarantine, name, category, bundle, scan):
        performed.append((name, category, bundle.identifier))
        profile.target.joinpath("SKILL.md").write_text(new_text, encoding="utf-8")
        profile.state["installed"][name]["content_hash"] = content_hash(profile.target)
        return profile.target

    monkeypatch.setattr(skills_hub_install, "install_from_quarantine", fake_install)
    plan = m.prepare("update", "reviewer")
    m.execute(m.consume(plan["token"], True), Writer())

    assert performed == [("reviewer", "development", "official/development/reviewer")]
    backups = list((profile.skills / ".hub" / "aro-backups").iterdir())
    assert len(backups) == 1
    assert "Old content" in (backups[0] / "SKILL.md").read_text(encoding="utf-8")
    assert "New original-source" in profile.target.joinpath("SKILL.md").read_text(encoding="utf-8")


def test_update_real_quarantine_install_replaces_verified_bytes_and_retains_backup(monkeypatch, profile):
    """No fake installer: exercise the original scan->quarantine->replace code."""
    from tools import skills_guard

    updated = "---\nname: reviewer\n---\nUpdated from verified original source.\n"
    _mock_update(monkeypatch, profile, updated)
    monkeypatch.setattr(
        skills_guard, "scan_skill",
        lambda *args, **kwargs: NS(verdict="clean", scan_provenance={}),
    )
    # The normal skills_hub_install.install_from_quarantine runs unmocked.
    # It deletes the existing target, moves staged files, and records real
    # installed bytes into the (disposable) profile's fake lockfile.
    plan = m.prepare("update", "reviewer")
    m.execute(m.consume(plan["token"], True), Writer())

    assert profile.target.joinpath("SKILL.md").read_text(encoding="utf-8") == updated
    assert profile.state["installed"]["reviewer"]["identifier"] == profile.original["identifier"]
    assert profile.state["installed"]["reviewer"]["content_hash"] == content_hash(profile.target)
    backups = list((profile.skills / ".hub" / "aro-backups").iterdir())
    assert len(backups) == 1
    assert "Old content" in backups[0].joinpath("SKILL.md").read_text(encoding="utf-8")


def test_blocked_update_never_calls_installer_and_keeps_original(monkeypatch, profile):
    _mock_update(monkeypatch, profile, "An unsafe changed bundle")
    from tools import skills_guard, skills_hub_install
    monkeypatch.setattr(skills_guard, "should_allow_install", lambda scan, force=False: (False, "blocked by scanner"))

    def fail(*args, **kwargs):
        raise AssertionError("No mutation should happen for blocked scan")

    monkeypatch.setattr(skills_hub_install, "install_from_quarantine", fail)
    plan = m.prepare("update", "reviewer")
    with pytest.raises(ValueError, match="blocked by scanner"):
        m.execute(m.consume(plan["token"], True), Writer())
    assert "Old content" in profile.target.joinpath("SKILL.md").read_text(encoding="utf-8")
    assert not (profile.skills / ".hub" / "aro-backups").exists()


def test_failed_update_restores_original_files_and_lock(monkeypatch, profile):
    _mock_update(monkeypatch, profile, "new version")
    from tools import skills_hub_install

    def fail_after_write(quarantine, name, category, bundle, scan):
        profile.target.joinpath("SKILL.md").write_text("Partial write", encoding="utf-8")
        profile.state["installed"][name]["content_hash"] = "sha256:wrong"
        raise RuntimeError("simulated crash before finishing install")

    monkeypatch.setattr(skills_hub_install, "install_from_quarantine", fail_after_write)
    plan = m.prepare("update", "reviewer")
    with pytest.raises(RuntimeError, match="simulated crash"):
        m.execute(m.consume(plan["token"], True), Writer())
    assert "Old content" in profile.target.joinpath("SKILL.md").read_text(encoding="utf-8")
    assert profile.state["installed"]["reviewer"]["content_hash"] == profile.original["content_hash"]
    backups = list((profile.skills / ".hub" / "aro-backups").iterdir())
    assert any("failed-" in item.name for item in backups)


def test_stale_crossprocess_lock_fails_closed(profile):
    plan = m.prepare("uninstall", "reviewer")
    confirmed = m.consume(plan["token"], True)
    root = profile.skills / ".hub" / "aro-actions"
    root.mkdir(parents=True, exist_ok=True)
    lock = root / "profile-mutation.lock"
    lock.write_text("old unfinished worker", encoding="utf-8")
    with pytest.raises(RuntimeError, match="mutation lock exists"):
        m.execute(confirmed, Writer())
    assert profile.target.is_dir()
    assert lock.exists()
