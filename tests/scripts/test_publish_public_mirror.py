"""Check the real mirror publisher against disposable local repositories."""
import os
import subprocess
from pathlib import Path

import pytest


PUBLISHER = Path(__file__).resolve().parents[2] / "scripts/release/publish-public-mirror.sh"


@pytest.fixture
def mirror_preview(tmp_path):
    source = tmp_path / "source"
    remote = tmp_path / "remote.git"
    scratch = tmp_path / "preview"
    scratch.mkdir()
    env = dict(
        os.environ, HOME=str(tmp_path), TMPDIR=str(scratch), GIT_CONFIG_GLOBAL=os.devnull,
        GIT_CONFIG_NOSYSTEM="1", GIT_ALLOW_PROTOCOL="file", ARO_MIRROR_URL=str(remote),
        GIT_AUTHOR_NAME="Fixture", GIT_COMMITTER_NAME="Fixture",
        GIT_AUTHOR_EMAIL="fixture@example.invalid", GIT_COMMITTER_EMAIL="fixture@example.invalid",
    )
    subprocess.run(["git", "init", "--quiet", str(source)], env=env, check=True)
    subprocess.run(["git", "init", "--quiet", "--bare", str(remote)], env=env, check=True)
    for name, contents in {
        "website/static/api/catalog.json": "{}",
        "website/static/oauth/client.json": "{}",
        ".agent/internal.md": "internal marker",
        "runtime.txt": "fixture review marker",
    }.items():
        file = source / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(contents, encoding="utf-8")
    subprocess.run(["git", "-C", str(source), "add", "."], env=env, check=True)
    subprocess.run(["git", "-C", str(source), "commit", "-qm", "fixture"], env=env, check=True)

    def run(pattern):
        return subprocess.run(
            ["bash", str(PUBLISHER), "HEAD"], cwd=source, env=dict(env, ARO_MIRROR_DENY=pattern),
            capture_output=True, text=True, timeout=30,
        )

    return run, scratch


@pytest.mark.platforms("posix")
def test_invalid_exclusion_regex_blocks_mirror(mirror_preview):
    preview, scratch = mirror_preview
    result = preview("[")
    assert result.returncode != 0
    assert "mirror exclusion scan failed" in result.stderr
    assert not list(scratch.iterdir())


@pytest.mark.platforms("posix")
def test_text_scan_inspects_the_exported_source(mirror_preview):
    preview, scratch = mirror_preview
    blocked = preview("fixture review marker")
    assert blocked.returncode != 0 and "runtime.txt" in blocked.stderr
    assert "fixture review marker" not in blocked.stderr

    allowed = preview("internal marker")
    assert allowed.returncode == 0, allowed.stderr
    snapshot, = scratch.glob("*/mirror")
    assert not (snapshot / ".agent").exists()
    assert (snapshot / "runtime.txt").read_text(encoding="utf-8") == "fixture review marker"
