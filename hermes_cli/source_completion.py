"""Legacy file-path entry point retained for pre-Aro source installers.

The beta.1 installer executes this path directly, including under Python
isolated mode. Keep the compatibility surface thin: all behavior belongs to
the canonical Aro implementation.
"""
from __future__ import annotations

import sys
from pathlib import Path

# Python isolated mode excludes the checkout from sys.path. Re-add the source
# root explicitly before importing aro_cli.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aro_cli.source_completion import main


if __name__ == "__main__":
    raise SystemExit(main())
