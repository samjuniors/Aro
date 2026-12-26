"""Standalone skill scripts resolve OLYQA's home, never a separate Hermes Agent's ~/.hermes."""

import os
import subprocess
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = [
    REPO_ROOT / "skills/productivity/google-workspace/scripts/_hermes_home.py",
    REPO_ROOT / "skills/research/grounded-citations/scripts/_hermes_home.py",
]


@pytest.mark.platforms("posix")  # HOME drives Path.home() only on POSIX
@pytest.mark.parametrize("script", SCRIPTS, ids=lambda p: p.parts[-3])
def test_fallback_home_without_hermes_constants(script, tmp_path):
    # -I with the script dir as the only extra path: hermes_constants is not importable,
    # so the stdlib fallback runs exactly as under a system Python.
    env = {k: v for k, v in os.environ.items() if k not in ("HERMES_HOME", "ARO_HOME", "PYTHONPATH")}
    env["HOME"] = str(tmp_path)
    code = (f"import sys; sys.path.insert(0, {str(script.parent)!r}); "
            "import _hermes_home as h; print(h.get_hermes_home())")
    out = subprocess.run([sys.executable, "-I", "-c", code], env=env, capture_output=True,
                         text=True, check=True).stdout.strip()
    assert out == str(tmp_path / ".olyqa")
