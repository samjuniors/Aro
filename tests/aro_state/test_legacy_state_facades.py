"""Every ``hermes_state_*`` module name resolves outside pytest.

The OLYQA rebrand moved the state modules to ``aro_state_*`` and deleted the
``hermes_state_*`` files, but production code still imports the old names.
``tests/conftest.py`` redirects those names with a meta-path finder, so the
suite stayed green while ``olyqa``, the gateway and the CI pre-check failed with
``ModuleNotFoundError``. These checks run in a fresh interpreter, outside that
finder, so a missing facade fails here.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_STATE_IMPORT = re.compile(r"^[ \t]*(?:from|import)[ \t]+((?:hermes|aro)_state\w*)", re.MULTILINE)
_SKIP_DIRS = {".git", "node_modules", ".venv", "venv", "website", "apps", "web", "ui-tui", "prototype"}


def _root_modules() -> set[str]:
    return {p.stem for p in ROOT.glob("*.py")}


def _python_files():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in _SKIP_DIRS]
        for name in filenames:
            if name.endswith(".py"):
                yield Path(dirpath, name)


def test_every_aro_state_module_has_a_hermes_state_facade():
    canonical = sorted(n for n in _root_modules() if n.startswith("aro_state_"))
    assert canonical, "no aro_state_* modules found at the repo root"
    missing = [n for n in canonical if not (ROOT / f"hermes_state_{n[len('aro_state_'):]}.py").is_file()]
    assert not missing, f"add hermes_state_* facades for: {missing}"


def test_state_module_imports_resolve_to_files():
    roots = _root_modules()
    broken: list[str] = []
    for path in _python_files():
        try:
            source = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        for match in _STATE_IMPORT.finditer(source):
            if match.group(1) not in roots:
                line = source.count("\n", 0, match.start()) + 1
                broken.append(f"{path.relative_to(ROOT)}:{line} imports {match.group(1)}")
    assert not broken, "imports of state modules that do not exist:\n" + "\n".join(broken)


def test_facades_alias_the_canonical_modules_in_a_fresh_interpreter():
    # A subprocess, so the conftest meta-path redirect cannot mask a missing facade.
    code = (
        "import importlib, pathlib, sys\n"
        "root = pathlib.Path(sys.argv[1])\n"
        "bad = []\n"
        "for p in sorted(root.glob('hermes_state_*.py')):\n"
        "    legacy = importlib.import_module(p.stem)\n"
        "    canonical = importlib.import_module('aro_state_' + p.stem[len('hermes_state_'):])\n"
        "    if legacy is not canonical: bad.append(p.stem)\n"
        "sys.exit('not aliased: ' + ', '.join(bad) if bad else 0)\n"
    )
    result = subprocess.run(
        [sys.executable, "-c", code, str(ROOT)],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
    )
    assert result.returncode == 0, result.stdout + result.stderr
