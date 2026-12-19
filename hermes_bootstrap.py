"""OLYQA backward compatibility facade (aliases aro_bootstrap)."""
import importlib.util
import os
import sys

# A venv whose editable finder predates the rename maps only hermes_* names; reach aro_* beside us.
if importlib.util.find_spec("aro_bootstrap") is None:
    sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import aro_bootstrap  # noqa: E402

sys.modules[__name__] = aro_bootstrap
