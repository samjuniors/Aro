"""Exercise the CI history check against real, disconnected Git histories."""
import json
import subprocess
import sys
from pathlib import Path

import pytest


SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "ci" / "check_pr_history.py"


@pytest.fixture
def history(tmp_path):
    def git(*args):
        return subprocess.check_output(
            [
                "git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                "-c", "commit.gpgsign=false", *args,
            ],
            cwd=tmp_path,
            text=True,
        ).strip()

    git("init", "--quiet", "--object-format=sha1", "--initial-branch=AroMain")
    git("commit", "--quiet", "--allow-empty", "--message=target root")
    base = git("rev-parse", "HEAD")
    tree = git("rev-parse", "HEAD^{tree}")
    orphan = git("commit-tree", tree, "-m", "disconnected root")
    return git, base, tree, orphan


def _run_check(tmp_path, monkeypatch, base, head, *, event_encoding="utf-8"):
    event = tmp_path / "event.json"
    event.write_text(
        json.dumps({"pull_request": {"base": {"sha": base}, "head": {"sha": head}}}),
        encoding=event_encoding,
    )
    output = tmp_path / "output.txt"
    monkeypatch.setenv("GITHUB_OUTPUT", str(output))
    result = subprocess.run([sys.executable, str(SCRIPT), str(event)], cwd=tmp_path, capture_output=True, text=True)
    report = (tmp_path / "review-status.json").read_text(encoding="utf-8")
    assert output.read_text(encoding="utf-8") == report
    _, _, payload = report.partition("=")
    return result, json.loads(payload)


@pytest.mark.parametrize("event_encoding", ["utf-8", "utf-8-sig"])
def test_accepts_target_branch_history_even_when_legacy_main_is_unrelated(
    tmp_path, monkeypatch, history, event_encoding,
):
    git, base, _, orphan = history
    git("update-ref", "refs/remotes/origin/main", orphan)
    git("commit", "--quiet", "--allow-empty", "--message=contributor change")
    head = git("rev-parse", "HEAD")

    result, report = _run_check(tmp_path, monkeypatch, base, head, event_encoding=event_encoding)

    assert result.returncode == 0, result.stdout + result.stderr
    assert base in result.stdout
    assert report == []


def test_rejects_disconnected_head_even_when_checkout_merge_has_shared_history(tmp_path, monkeypatch, history):
    git, base, tree, orphan = history
    git("update-ref", "refs/remotes/origin/main", base)
    merge = git("commit-tree", tree, "-p", base, "-p", orphan, "-m", "synthetic PR merge checkout")
    git("checkout", "--quiet", "--detach", merge)

    result, report = _run_check(tmp_path, monkeypatch, base, orphan)

    assert result.returncode == 1, result.stdout + result.stderr
    assert "no common ancestor" in result.stdout
    assert report[0]["results"][0]["kind"] == "action_required"
