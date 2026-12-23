"""Real forced-process-death acceptance for a disposable native skill update.

This test deliberately KILLS a child Python process while its update has
removed the old live folder but before installing the new version. Unlike a
synthetic receipt test, this exercises the destructive filesystem boundary.

Only pytest's tmp_path is writable. No network, real home, credentials, or
installed skills are used. A retained old-version backup and original lock
row must survive process death. This does NOT claim automatic crash recovery:
a stale mutation lock intentionally blocks further changes until verified
manual recovery. See architecture ADR 0031.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

from tools.skills_guard import content_hash


# Executed in a *different* OS process; monkeypatch state from pytest does
# not leak into the worker. Every path is rooted in the passed tmp_path.
_KILL_DURING_REPLACEMENT = r'''
import contextlib
import json
import os
import shutil
import sys
import time
from pathlib import Path
from types import SimpleNamespace as NS

root = Path(sys.argv[1]).resolve()
home = root / "qa-profile"
skills = home / "skills"
target = skills / "development" / "reviewer"
hub = skills / ".hub"
quarantine_root = hub / "quarantine"
marker = root / "at-destructive-boundary.marker"

from tools import aro_desktop_skill_mutations as mutations
from tools import skills_guard, skills_hub, skills_hub_install, skills_hub_search
from tools.skills_hub_models import SkillBundle

# The parent constructed the original skill and the lockfile.
lockfile = hub / "lock.json"

class IsolatedLock:
    def load(self):
        return json.loads(lockfile.read_text(encoding="utf-8"))

    def save(self, data):
        lockfile.write_text(json.dumps(data), encoding="utf-8")

    def get_installed(self, name):
        return self.load()["installed"].get(name)

    def record_install(self, **kwargs):
        data = self.load()
        data["installed"][kwargs["name"]] = {
            "identifier": kwargs["identifier"],
            "source": kwargs["source"],
            "trust_level": kwargs["trust_level"],
            "content_hash": kwargs["skill_hash"],
            "install_path": kwargs["install_path"],
        }
        self.save(data)

skills_hub.HubLockFile = IsolatedLock
skills_hub._skills_dir = lambda: skills
skills_hub._quarantine_dir = lambda: quarantine_root
skills_hub.ensure_hub_dirs = lambda: quarantine_root.mkdir(parents=True, exist_ok=True)
skills_hub.skills_hub_http_session = contextlib.nullcontext
skills_hub.append_audit_log = lambda *a, **k: None
mutations._home = lambda: str(home.resolve())

new_text = "---\nname: reviewer\n---\nNEW version for forced-kill test.\n"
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

skills_hub_search.create_source_router = lambda: [Source()]
skills_guard.scan_skill = lambda *a, **kw: NS(verdict="clean")
skills_guard.should_allow_install = lambda scan, force=False: (True, "safe")

# Hook the REAL legacy installer at exactly the directory-destruction point.
# Delete the old folder, persist a marker, then block until the parent kills
# this process. This is not a mocked "successful" installer.
original_rmtree = shutil.rmtree
def pause_after_rmtree(path, *args, **kwargs):
    original_rmtree(path, *args, **kwargs)
    if Path(path).resolve() == target.resolve():
        marker.write_text("old folder removed; child is paused", encoding="utf-8")
        time.sleep(90)

shutil.rmtree = pause_after_rmtree

plan = mutations.prepare("update", "reviewer")
mutations.execute(mutations.consume(plan["token"], True), sys.stdout)
'''


@pytest.mark.skipif(sys.platform == "emscripten", reason="No child processes on this platform")
def test_forced_kill_during_real_update_keeps_original_backup_and_recoverable_lock(tmp_path):
    """Force-kill the process mid-replacement; inspect *disk* after it dies."""
    root = tmp_path.resolve()
    home = root / "qa-profile"
    skills = home / "skills"
    target = skills / "development" / "reviewer"
    hub = skills / ".hub"
    hub.mkdir(parents=True)
    target.mkdir(parents=True)
    original_text = "---\nname: reviewer\n---\nOLD original version.\n"
    (target / "SKILL.md").write_text(original_text, encoding="utf-8")

    original = {
        "identifier": "official/development/reviewer",
        "source": "official",
        "trust_level": "builtin",
        "content_hash": content_hash(target),
        "install_path": "development/reviewer",
    }
    (hub / "lock.json").write_text(json.dumps({"installed": {"reviewer": original}}), encoding="utf-8")
    marker = root / "at-destructive-boundary.marker"
    cmd = [sys.executable, "-u", "-c", _KILL_DURING_REPLACEMENT, str(root)]
    env = {
        **os.environ,
        "PYTHONDONTWRITEBYTECODE": "1",
        "HERMES_HOME": str(home),
        "HOME": str(root),
        "USERPROFILE": str(root),
        "APPDATA": str(root / "AppData" / "Roaming"),
        "LOCALAPPDATA": str(root / "AppData" / "Local"),
    }
    proc = subprocess.Popen(
        cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        cwd=str(Path(__file__).resolve().parents[2]), env=env,
    )
    try:
        deadline = time.monotonic() + 25
        while time.monotonic() < deadline and not marker.exists():
            if proc.poll() is not None:
                out, err = proc.communicate(timeout=5)
                pytest.fail(
                    f"Update subprocess exited before critical boundary: {proc.returncode}\n"
                    f"stdout={out[-2000:]!r}\nstderr={err[-4000:]!r}"
                )
            time.sleep(0.05)
        assert marker.exists(), "Update did not reach the destructive boundary"
        assert proc.poll() is None, "Worker exited before forced termination"
        proc.kill()  # SIGKILL / Windows TerminateProcess; bypasses Python finally.
        proc.communicate(timeout=10)

        assert not target.exists(), "The test must really reach the dangerous gap"
        backups_root = hub / "aro-backups"
        backups = list(backups_root.iterdir())
        assert len(backups) == 1
        backup = backups[0]
        assert (backup / "SKILL.md").read_text(encoding="utf-8") == original_text
        assert content_hash(backup) == original["content_hash"]

        remaining_lock = json.loads((hub / "lock.json").read_text(encoding="utf-8"))
        assert remaining_lock["installed"]["reviewer"] == original
        stale_lock = hub / "aro-actions" / "profile-mutation.lock"
        assert stale_lock.exists(), "Crash must leave fail-closed mutation lock"

        # Demonstrate recoverability only within this disposable profile.
        # Production must require a verified recovery workflow; it must not
        # steal stale locks or silently overwrite potentially changed files.
        os.replace(backup, target)
        assert content_hash(target) == original["content_hash"]
        assert (target / "SKILL.md").read_text(encoding="utf-8") == original_text
        assert stale_lock.exists()
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.communicate(timeout=10)
