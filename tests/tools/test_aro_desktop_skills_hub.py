"""OLYQA Desktop Skills Hub: no-network, non-installing contract and safety tests."""
from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace as NS

import pytest

from tools import aro_desktop_skills_hub as hub


def _meta(name="review", identifier="skills-sh/org/review", trust="community"):
    return NS(
        name=name, identifier=identifier, description="A review helper", source="skills-sh",
        trust_level=trust, repo=None, tags=["code"],
    )


def test_empty_search_does_not_create_sources_or_contact_network(monkeypatch):
    from tools import skills_hub_search

    def fail():
        raise AssertionError("empty search must not initialize network adapters")

    monkeypatch.setattr(skills_hub_search, "create_source_router", fail)
    assert hub.search("  ") == {
        "results": [], "source_counts": {}, "timed_out": [], "installed": {}
    }


def test_search_preserves_source_counts_and_trust_deduplication(monkeypatch):
    from tools import skills_hub_search

    source = object()
    monkeypatch.setattr(skills_hub_search, "create_source_router", lambda: [source])
    captured = {}

    def fake_search(adapters, **kwargs):
        captured.update(kwargs)
        assert adapters == [source]
        return (
            [_meta(trust="community"), _meta(trust="trusted"), _meta("other", "github/other")],
            {"skills-sh": 2, "github": 1}, ["clawhub"],
        )

    monkeypatch.setattr(skills_hub_search, "parallel_search_sources", fake_search)
    monkeypatch.setattr(hub, "_installed", lambda: {"skills-sh/org/review": {"name": "review"}})
    result = hub.search("review", source="skills-sh", limit=2)

    assert [r["identifier"] for r in result["results"]] == [
        "skills-sh/org/review", "github/other"
    ]
    assert result["results"][0]["trust_level"] == "trusted"
    assert result["installed"]["skills-sh/org/review"]["name"] == "review"
    assert result["source_counts"] == {"skills-sh": 2, "github": 1}
    assert result["timed_out"] == ["clawhub"]
    assert captured["source_filter"] == "skills-sh"


def test_source_catalog_marks_index_covered_sources_only_when_available(monkeypatch):
    from tools import skills_hub_search

    class Source:
        def __init__(self, source_id, is_available=False):
            self._id = source_id
            self.is_available = is_available

        def source_id(self):
            return self._id

        def search(self, query, limit=12):
            assert query == "" and limit == 12
            return [_meta()]

    monkeypatch.setattr(skills_hub_search, "create_source_router", lambda: [
        Source("hermes-index", True), Source("github"), Source("official"),
    ])
    monkeypatch.setattr(hub, "_installed", lambda: {})
    data = hub.sources()
    assert data["index_available"] is True
    assert data["sources"][1]["searchable"] is False
    assert data["sources"][2]["searchable"] is True
    assert data["featured"][0]["identifier"] == "skills-sh/org/review"


def test_preview_reads_only_bundle_text_and_manifest(monkeypatch):
    bundle = NS(files={"SKILL.md": b"---\nname: review\n---\n", "icon.png": b"\xff\xfe"},
                source="skills-sh", name="review")
    monkeypatch.setattr(hub, "_resolve", lambda ident: (_meta(), bundle))
    preview = hub.preview("skills-sh/org/review")

    assert preview["skill_md"].startswith("---")
    assert preview["files"] == ["SKILL.md", "icon.png"]
    assert preview["identifier"] == "skills-sh/org/review"


def test_scan_is_non_installing_and_unique_quarantine_is_cleaned(monkeypatch, tmp_path):
    from tools import skills_guard, skills_hub

    quarantine = tmp_path / "quarantine"
    quarantine.mkdir()
    monkeypatch.setattr(skills_hub, "ensure_hub_dirs", lambda: None)
    monkeypatch.setattr(skills_hub, "_quarantine_dir", lambda: quarantine)
    monkeypatch.setattr(hub, "_resolve", lambda ident: (
        _meta(), NS(name="review", source="skills-sh", identifier=ident,
                    files={"SKILL.md": "---\nname: review\n---\n", "scripts/check.py": b"pass\n"})))

    def fake_scan(path, source=""):
        assert (path / "SKILL.md").exists()
        assert (path / "scripts" / "check.py").read_bytes() == b"pass\n"
        assert source == "skills-sh/org/review"
        return NS(
            skill_name="review", source=source, trust_level="community",
            verdict="suspicious", summary="Requires review",
            findings=[NS(severity="high", category="external", file="SKILL.md",
                         line=2, description="Review instructions")],
        )

    monkeypatch.setattr(skills_guard, "scan_skill", fake_scan)
    monkeypatch.setattr(skills_guard, "should_allow_install", lambda result, force: (None, "confirm first"))
    result = hub.scan("skills-sh/org/review")

    assert result["policy"] == "ask"
    assert result["policy_reason"] == "confirm first"
    assert result["severity_counts"]["high"] == 1
    assert list(quarantine.iterdir()) == []


def test_scan_rejects_traversal_before_writing_any_skill(monkeypatch, tmp_path):
    from tools import skills_hub

    quarantine = tmp_path / "quarantine"
    quarantine.mkdir()
    monkeypatch.setattr(skills_hub, "ensure_hub_dirs", lambda: None)
    monkeypatch.setattr(skills_hub, "_quarantine_dir", lambda: quarantine)
    monkeypatch.setattr(hub, "_resolve", lambda ident: (
        _meta(), NS(name="review", source="skills-sh", identifier=ident,
                    files={"../outside.py": b"malicious"})))

    with pytest.raises(ValueError):
        hub.scan("skills-sh/org/review")
    assert not (tmp_path / "outside.py").exists()
    assert list(quarantine.iterdir()) == []


def test_preview_and_scan_reject_unresolved_identifier(monkeypatch):
    monkeypatch.setattr(hub, "_resolve", lambda ident: (_ for _ in ()).throw(
        hub.SkillHubNotFound("Skill not found")))
    with pytest.raises(hub.SkillHubNotFound):
        hub.preview("unknown")
    with pytest.raises(hub.SkillHubNotFound):
        hub.scan("unknown")
