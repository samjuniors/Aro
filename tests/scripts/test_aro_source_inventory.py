"""Read-only three-source intake contracts; no upstream code or network used."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "aro_upstream_intake.py"
sys.path.insert(0, str(ROOT / "scripts"))
spec = importlib.util.spec_from_file_location("aro_source_inventory", ROOT / "scripts" / "aro_source_inventory.py")
inventory = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inventory)


def fixtures(tmp_path):
    registry = json.loads((ROOT / "scripts" / "aro_sources.json").read_text(encoding="utf-8"))
    sources = tmp_path / "sources.json"
    sources.write_text(json.dumps(registry), encoding="utf-8")
    snapshots = tmp_path / "snapshots"
    snapshots.mkdir()
    for source in registry["sources"]:
        (snapshots / f"{source['id']}.json").write_text(json.dumps({
            "repository": source["repository"], "sha": source["last_inspected_sha"],
            "subject": "fix ``` </script> [untrusted](https://example.invalid)",
            "files": [{"filename": "tools/permissions/handler.py", "status": "modified"}],
        }), encoding="utf-8")
    return registry, sources, snapshots


def test_three_sources_replay_and_legacy_git_mode(tmp_path):
    registry, sources, snapshots = fixtures(tmp_path)
    output, markdown = tmp_path / "report.json", tmp_path / "report.md"
    command = [sys.executable, str(SCRIPT), "--sources-file", str(sources),
               "--snapshots-dir", str(snapshots), "--json-out", str(output), "--markdown-out", str(markdown)]
    for _ in range(2):
        subprocess.run(command, cwd=ROOT, check=True, capture_output=True)
        report = json.loads(output.read_text(encoding="utf-8"))
        assert [row["repository"] for row in report["sources"]] == [row["repository"] for row in registry["sources"]]
        assert report["automatic_adoption"] is False
        assert all(row["owner_decision"] == "RESEARCH" for row in report["sources"])
        assert markdown.read_text(encoding="utf-8").count("```") == 2 * len(registry["sources"])
        if _ == 0:
            first = output.read_bytes()
        else:
            assert output.read_bytes() == first
    repository = tmp_path / "local-git"
    repository.mkdir()
    subprocess.run(["git", "init", "--quiet"], cwd=repository, check=True, capture_output=True)
    subprocess.run(["git", "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                    "-c", "commit.gpgsign=false", "-c", f"core.hooksPath={repository / 'no-hooks'}",
                    "commit", "--allow-empty", "-qm", "fixture"], cwd=repository, check=True, capture_output=True)
    subprocess.run([sys.executable, str(SCRIPT), "--aro", "HEAD", "--upstream", "HEAD",
                    "--limit", "1", "--json-out", str(output), "--markdown-out", str(markdown)],
                   cwd=repository, check=True, capture_output=True)
    assert json.loads(output.read_text(encoding="utf-8"))["snapshot"]["paths"] == 0


def test_untrusted_identity_limits_and_failure_preserve_reports(tmp_path, monkeypatch):
    registry, sources, snapshots = fixtures(tmp_path)
    for key, bad in [("id", "../escape"), ("repository", "owner/repo;whoami"),
                     ("url", "https://example.invalid/repo"), ("last_inspected_sha", "--help")]:
        changed = json.loads(json.dumps(registry))
        changed["sources"][0][key] = bad
        sources.write_text(json.dumps(changed), encoding="utf-8")
        with pytest.raises(ValueError):
            inventory.load_sources(sources)
    sources.write_text(json.dumps(registry), encoding="utf-8")
    source = registry["sources"][-1]
    path = snapshots / f"{source['id']}.json"
    snapshot = json.loads(path.read_text(encoding="utf-8"))
    snapshot["sha"] = "0" * 40
    path.write_text(json.dumps(snapshot), encoding="utf-8")
    output = tmp_path / "existing.json"
    output.write_text("preserved", encoding="utf-8")
    monkeypatch.setattr(sys, "argv", ["intake", "--sources-file", str(sources), "--snapshots-dir", str(snapshots),
                                    "--json-out", str(output), "--markdown-out", str(tmp_path / "new.md")])
    with pytest.raises(ValueError, match="repository/revision"):
        inventory.main()
    assert output.read_text(encoding="utf-8") == "preserved"
    assert not (tmp_path / "new.md").exists()
    with pytest.raises(ValueError, match="Redirect"):
        inventory.NoRedirect().redirect_request(None, None, 302, "redirect", {}, "http://127.0.0.1/")
    path.write_text(" " * (inventory.MAX_BYTES + 1), encoding="utf-8")
    with pytest.raises(ValueError, match="exceeds"):
        inventory.read_json(path)


class GitHubFixture:
    """Public-API protocol fixture; the collector still performs real JSON/file I/O."""

    def __init__(self, source):
        self.source = source
        self.urls = []
        self.bad_page = None
        self.foreign_link = False
        self.duplicate_file = False
        self.comparison_size = 1

    def open(self, request, timeout):
        url = request.full_url
        self.urls.append(url)
        assert timeout == 20 and not request.has_header("Authorization")
        parts = urlsplit(url)
        query = parse_qs(parts.query)
        page, size = int(query.get("page", [1])[0]), int(query.get("per_page", [300])[0])
        start = (page - 1) * size
        head = self.source["last_inspected_sha"]
        base = "a" * 40
        subject = "fix ``` </script>"
        if "/compare/" in parts.path:
            commits = [{"sha": f"{index:040x}", "commit": {"message": subject}}
                       for index in range(1, 102)]
            commits[-1]["sha"] = head
            data = {"base_commit": {"sha": base}, "status": "ahead", "ahead_by": 101,
                    "behind_by": 0, "total_commits": 101, "commits": commits[start:start + size]}
            if page == 1:
                data["files"] = [{"filename": "renamed.py", "status": "renamed", "previous_filename": "old.py"}]
                data["files"] += [{"filename": f"delta-{index}.py", "status": "modified"}
                                  for index in range(1, self.comparison_size)]
            more = start + size < len(commits)
        elif parts.path.endswith("/commits"):
            data = [{"sha": head, "commit": {"message": subject}},
                    {"sha": base, "commit": {"message": "previous"}}]
            more = False
        else:
            files = [{"filename": f"tools/file-{index}.py", "status": "modified"} for index in range(301)]
            data = {"sha": head, "commit": {"message": subject}, "parents": [{"sha": base}],
                    "files": files[start:start + size]}
            if self.bad_page == page:
                data["sha"] = "0" * 40
            if self.duplicate_file and page == 2:
                data["files"][0]["filename"] = "tools/file-0.py"
            more = start + size < len(files)
        query.update(page=[str(page + 1)], per_page=[str(size)])
        route = parts.path.split("/", 4)[-1]
        next_url = urlunsplit(parts._replace(path=f"/repositories/123/{route}", query=urlencode(query, doseq=True)))
        if self.foreign_link:
            next_url = "http://127.0.0.1/private"
        body = json.dumps(data).encode()

        class Response:
            headers = {"Link": f'<{next_url}>; rel="next"'} if more else {}

            def __enter__(self):
                return self

            def __exit__(self, *args):
                pass

            def geturl(self):
                return url

            def read(self, limit):
                return body[:limit]

        return Response()


def test_paginated_commit_and_delta_have_identical_offline_replay(tmp_path, monkeypatch):
    registry, sources, snapshots = fixtures(tmp_path)
    source = registry["sources"][0]
    upstream = GitHubFixture(source)
    monkeypatch.setattr(inventory, "build_opener", lambda *_: upstream)
    current = inventory.fetch_snapshot(source)
    assert len(current["files"]) == 301
    assert current["files_complete"] is True
    assert current["history"]["mode"] == "recent-history"
    assert len(current["history"]["commits"]) == 2
    delta = inventory.fetch_snapshot(source, previous_sha="a" * 40, history_limit=200)
    assert len(delta["history"]["commits"]) == 101
    assert not delta["history"]["truncated"]
    assert delta["history"]["comparison_files"][0]["previous_filename"] == "old.py"
    assert sum("/compare/" in url for url in upstream.urls) == 2
    upstream.comparison_size = 300
    bounded = inventory.fetch_snapshot(source, previous_sha="a" * 40, history_limit=1)
    assert len(bounded["history"]["commits"]) == 1 and bounded["history"]["truncated"]
    assert not bounded["history"]["comparison_files_complete"]
    unchanged = inventory.fetch_snapshot(source, previous_sha=source["last_inspected_sha"])
    assert unchanged["history"]["status"] == "identical" and unchanged["history"]["commits"] == []

    single = {"version": 1, "sources": [source]}
    sources.write_text(json.dumps(single), encoding="utf-8")
    previous = tmp_path / "previous.json"
    previous.write_text(json.dumps({"version": 1, "sources": [{**source, "last_inspected_sha": "a" * 40}]}), encoding="utf-8")
    (snapshots / f"{source['id']}.json").write_text(json.dumps(delta), encoding="utf-8")
    output, markdown = tmp_path / "report.json", tmp_path / "report.md"
    arguments = ["--sources-file", str(sources), "--previous-sources-file", str(previous),
                 "--snapshots-dir", str(snapshots), "--history-limit", "200", "--path-limit", "2",
                 "--json-out", str(output), "--markdown-out", str(markdown)]
    monkeypatch.setattr(sys, "argv", ["intake", *arguments])
    inventory.main()
    expected = output.read_bytes(), markdown.read_bytes()
    subprocess.run([sys.executable, str(SCRIPT), *arguments], cwd=ROOT, check=True, capture_output=True)
    assert (output.read_bytes(), markdown.read_bytes()) == expected
    report = json.loads(output.read_text(encoding="utf-8"))["sources"][0]
    assert report["reported_file_count"] == 301 and len(report["paths"]) == 2
    assert report["history"]["total_commits"] == 101
    assert markdown.read_text(encoding="utf-8").count("```") == 2


def test_pagination_identity_budgets_and_baselines_fail_before_writes(tmp_path, monkeypatch):
    registry, sources, snapshots = fixtures(tmp_path)
    source = registry["sources"][0]
    upstream = GitHubFixture(source)
    monkeypatch.setattr(inventory, "build_opener", lambda *_: upstream)
    upstream.bad_page = 2
    with pytest.raises(ValueError, match="revision|identity"):
        inventory.fetch_snapshot(source)
    upstream.bad_page, upstream.duplicate_file = None, True
    with pytest.raises(ValueError, match="duplicate"):
        inventory.fetch_snapshot(source)
    upstream.duplicate_file, upstream.foreign_link = False, True
    with pytest.raises(ValueError, match="pagination"):
        inventory.fetch_snapshot(source)
    upstream.foreign_link = False
    monkeypatch.setattr(inventory, "MAX_FILES", 100)
    capped = inventory.fetch_snapshot(source)
    assert len(capped["files"]) == 100 and not capped["files_complete"]
    monkeypatch.setattr(inventory, "MAX_FILES", 3000)
    monkeypatch.setattr(inventory, "MAX_REQUESTS", 1)
    with pytest.raises(ValueError, match="budget"):
        inventory.fetch_snapshot(source)
    monkeypatch.setattr(inventory, "MAX_REQUESTS", 60)
    monkeypatch.setattr(inventory, "MAX_TOTAL_BYTES", 1)
    with pytest.raises(ValueError, match="budget"):
        inventory.fetch_snapshot(source)
    monkeypatch.setattr(inventory, "MAX_TOTAL_BYTES", 20_000_000)

    output, markdown = tmp_path / "existing.json", tmp_path / "existing.md"
    output.write_text("prior JSON", encoding="utf-8")
    markdown.write_text("prior Markdown", encoding="utf-8")
    before = {path: path.read_bytes() for path in snapshots.iterdir()}
    arguments = ["intake", "--sources-file", str(sources), "--snapshots-dir", str(snapshots),
                 "--refresh", "--json-out", str(output), "--markdown-out", str(markdown)]
    monkeypatch.setattr(sys, "argv", arguments)
    # The fixture answers for the first identity only: later sources cannot publish a partial refresh.
    with pytest.raises(ValueError, match="revision|identity"):
        inventory.main()
    assert {path: path.read_bytes() for path in snapshots.iterdir()} == before
    assert output.read_text(encoding="utf-8") == "prior JSON"
    assert markdown.read_text(encoding="utf-8") == "prior Markdown"
    wrong = tmp_path / "wrong-baseline.json"
    changed = json.loads(json.dumps(registry))
    changed["sources"][0]["repository"] = "elsewhere/repository"
    changed["sources"][0]["url"] = "https://github.com/elsewhere/repository"
    wrong.write_text(json.dumps(changed), encoding="utf-8")
    monkeypatch.setattr(sys, "argv", [*arguments, "--previous-sources-file", str(wrong)])
    with pytest.raises(ValueError, match="baseline"):
        inventory.main()
