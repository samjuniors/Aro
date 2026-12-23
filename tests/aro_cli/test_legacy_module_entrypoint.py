"""The desktop and legacy launchers execute the compatibility namespace with -m."""

import os
from pathlib import Path
import subprocess
import sys


def test_legacy_module_entrypoint_runs_canonical_cli(tmp_path):
    env = dict(os.environ, HERMES_HOME=str(tmp_path / "home"),
               HERMES_RUNTIME_DIR=str(tmp_path / "runtime"))
    result = subprocess.run(
        [sys.executable, "-m", "hermes_cli.main", "--help"],
        cwd=Path(__file__).resolve().parents[2],
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "usage:" in result.stdout.lower()


def test_legacy_source_completion_file_entrypoint_supports_isolated_mode(tmp_path):
    repo_root = Path(__file__).resolve().parents[2]
    command = [
        sys.executable,
        "-I",
        "-B",
        str(repo_root / "hermes_cli" / "source_completion.py"),
        "--help",
    ]
    result = subprocess.run(
        command,
        cwd=tmp_path,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "--source" in result.stdout


def test_legacy_launcher_file_entrypoint_supports_isolated_mode(tmp_path):
    repo_root = Path(__file__).resolve().parents[2]
    result = subprocess.run(
        [
            sys.executable,
            "-I",
            "-B",
            str(repo_root / "hermes_cli" / "_launchers.py"),
            "--print-runtime-command",
        ],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "aro_cli.main" in result.stdout

