"""Tests for OLYQA upstream sync and security pre-screener (scripts/aro_upstream_sync.py)."""
from __future__ import annotations

import json
from pathlib import Path
import sys
import pytest

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT / "scripts"))

from scripts.aro_upstream_sync import generate_advisory_report, main, prescreen_source


def test_prescreen_source_security_and_backend_classification():
    source = {
        "id": "hermes",
        "repository": "NousResearch/hermes-agent",
        "last_inspected_sha": "a" * 40,
    }
    snapshot = {
        "history": {
            "commits": [
                {
                    "sha": "1" * 40,
                    "subject": "fix(security): patch CVE-2026-1234 sandbox escape in docker backend",
                    "paths": ["tools/environments/docker.py"],
                },
                {
                    "sha": "2" * 40,
                    "subject": "feat(provider): introduce new deepseek reasoning model adapter",
                    "paths": ["agent/providers/deepseek.py"],
                },
                {
                    "sha": "3" * 40,
                    "subject": "docs: update contributor guide formatting",
                    "paths": ["docs/contributing.md"],
                },
            ]
        }
    }

    result = prescreen_source(source, snapshot)
    assert result["id"] == "hermes"
    assert len(result["security_advisories"]) == 1
    assert result["security_advisories"][0]["sha"] == "1" * 40
    assert "CVE-2026-1234" in result["security_advisories"][0]["subject"]

    assert len(result["backend_candidates"]) == 1
    assert result["backend_candidates"][0]["sha"] == "2" * 40

    assert len(result["other_candidates"]) == 1
    assert result["other_candidates"][0]["sha"] == "3" * 40
    assert result["total_commits"] == 3


def test_generate_advisory_report_formatting():
    screened = [
        {
            "id": "hermes",
            "repository": "NousResearch/hermes-agent",
            "last_inspected_sha": "a" * 40,
            "security_advisories": [
                {
                    "sha": "1234567890abcdef",
                    "subject": "fix(authz): credential leak on session restore",
                    "priority": "security-review",
                    "paths": ["aro_cli/auth.py"],
                }
            ],
            "backend_candidates": [],
            "other_candidates": [],
            "total_commits": 1,
        },
        {
            "id": "harness2",
            "repository": "google-research/harness2",
            "last_inspected_sha": "b" * 40,
            "security_advisories": [],
            "backend_candidates": [
                {
                    "sha": "abcdef1234567890",
                    "subject": "feat(evals): add schema validator benchmark",
                    "priority": "feature-review",
                    "paths": ["benchmarks/schema.py"],
                }
            ],
            "other_candidates": [],
            "total_commits": 1,
        },
    ]

    report = generate_advisory_report(screened, "2026-11-04")
    assert "# OLYQA Upstream Sync Advisory — 2026-11-04" in report
    assert "credential leak on session restore" in report
    assert "Zero unreviewed security advisories" in report
    assert "Operational Notice (ADR 0022)" in report


def test_main_cli_execution(tmp_path: Path):
    sources_file = tmp_path / "sources.json"
    sources_file.write_text(
        json.dumps({
            "version": 1,
            "sources": [
                {
                    "id": "test-upstream",
                    "repository": "test/upstream",
                    "url": "https://github.com/test/upstream",
                    "default_branch": "main",
                    "license": "MIT",
                    "last_inspected_sha": "1234567890123456789012345678901234567890",
                    "review_role": "backend testing",
                    "owner_decision": "RESEARCH",
                }
            ],
        }),
        encoding="utf-8",
    )

    snapshots_dir = tmp_path / "snapshots"
    snapshots_dir.mkdir()
    (snapshots_dir / "test-upstream.json").write_text(
        json.dumps({
            "snapshot_version": 2,
            "history": {
                "commits": [
                    {
                        "sha": "9999999999999999999999999999999999999999",
                        "subject": "fix: resolve race in message buffer",
                        "paths": ["gateway/session.py"],
                    }
                ]
            },
        }),
        encoding="utf-8",
    )

    out_md = tmp_path / "advisory.md"
    out_json = tmp_path / "advisory.json"

    ret = main([
        "--sources-file", str(sources_file),
        "--snapshots-dir", str(snapshots_dir),
        "--output", str(out_md),
        "--json-out", str(out_json),
    ])

    assert ret == 0
    assert out_md.exists()
    assert "OLYQA Upstream Sync Advisory" in out_md.read_text(encoding="utf-8")
    assert out_json.exists()
    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert data["sources"][0]["id"] == "test-upstream"
