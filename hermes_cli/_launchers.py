"""Legacy file-path entry point retained for pre-OLYQA source installers.

The beta.1 Windows installer executes this path directly under Python
isolated mode. Keep launcher publication in the canonical OLYQA implementation.
"""
from __future__ import annotations

from pathlib import Path
import runpy
import sys

# Python isolated mode excludes the checkout from sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

if __name__ == "__main__":
    runpy.run_module("aro_cli._launchers", run_name="__main__", alter_sys=True)
