"""Hermes backward compatibility facade (aliases aro_bootstrap)."""
import importlib.util
import os
import sys

if "aro_bootstrap" not in sys.modules and importlib.util.find_spec("aro_bootstrap") is None:
    _aro_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "aro_bootstrap.py")
    _aro_spec = importlib.util.spec_from_file_location("aro_bootstrap", _aro_path)
    if _aro_spec is not None and _aro_spec.loader is not None:
        _aro_mod = importlib.util.module_from_spec(_aro_spec)
        sys.modules["aro_bootstrap"] = _aro_mod
        _aro_spec.loader.exec_module(_aro_mod)

import aro_bootstrap

sys.modules[__name__] = aro_bootstrap
