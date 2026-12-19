"""Legacy file-path entry point retained for pre-OLYQA source installers.

The beta.1 installer executes this path directly, including under Python
isolated mode. Keep the compatibility surface thin: all behavior belongs to
the canonical OLYQA implementation.
"""
from __future__ import annotations

from pathlib import Path
import sys

# Python isolated mode excludes the checkout from sys.path. Re-add the source
# root explicitly before importing aro_cli.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aro_cli.source_completion import main  # noqa: E402


if __name__ == "__main__":
    raise SystemExit(main())
