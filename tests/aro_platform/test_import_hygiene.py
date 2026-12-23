from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys


def test_platform_modules_only_import_stdlib_and_hermes_platform() -> None:
    root = Path(__file__).resolve().parents[2]
    code = """
import sys
before = set(sys.modules)
import aro_platform.host.facts
import aro_platform.host.runtime
import aro_platform.host.products
import aro_platform.declaration
import aro_platform.resolver
import aro_platform.resolver.app
import aro_platform.resolver.availability
import aro_platform.resolver.known_dirs
import hermes_platform.host.facts
new_top_levels = {name.partition('.')[0] for name in set(sys.modules) - before}
unexpected = sorted(
    name
    for name in new_top_levels
    if name not in sys.stdlib_module_names and not name.startswith(('hermes_platform', 'aro_platform'))
)
assert not unexpected, unexpected
"""
    env = os.environ.copy()
    env["PYTHONPATH"] = "."

    subprocess.run(
        [sys.executable, "-c", code],
        cwd=root,
        env=env,
        check=True,
    )
