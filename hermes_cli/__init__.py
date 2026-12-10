"""Aro CLI - Compatibility redirection facade for Aro Agent.

Forwards all imports from hermes_cli to aro_cli with full module identity
preservation so legacy and plugin consumers resolve identically.
"""

from __future__ import annotations

import importlib
import importlib.abc
import importlib.machinery
import importlib.util
from pathlib import Path
import sys

if "aro_cli" not in sys.modules and importlib.util.find_spec("aro_cli") is None:
    # Pre-PM editable installs map only top-level `hermes_cli` until `hermes_bootstrap`
    # runs harden_import_path(); resolve sibling `aro_cli` without mutating sys.path early.
    _aro_dir = Path(__file__).resolve().parent.parent / "aro_cli"
    _aro_init = _aro_dir / "__init__.py"
    if _aro_init.is_file():
        _aro_spec = importlib.util.spec_from_file_location(
            "aro_cli",
            str(_aro_init),
            submodule_search_locations=[str(_aro_dir)],
        )
        if _aro_spec is not None and _aro_spec.loader is not None:
            _aro_mod = importlib.util.module_from_spec(_aro_spec)
            sys.modules["aro_cli"] = _aro_mod
            _aro_spec.loader.exec_module(_aro_mod)

from aro_cli import *
from aro_cli import (
    __release_date__,
    _ensure_utf8,
)


class _HermesToAroCliLoader(importlib.abc.Loader):
    def __init__(self, target_name: str) -> None:
        self.target_name = target_name

    def get_code(self, fullname):
        # runpy executes the canonical source as __main__; normal imports still
        # share the canonical module object through exec_module below.
        target_spec = importlib.util.find_spec(self.target_name)
        return target_spec.loader.get_code(self.target_name)

    def create_module(self, spec):
        return None

    def exec_module(self, module):
        mod = importlib.import_module(self.target_name)
        sys.modules[module.__name__] = mod
        parts = module.__name__.split(".")
        parent_name = ".".join(parts[:-1])
        if parent_name in sys.modules:
            setattr(sys.modules[parent_name], parts[-1], mod)


class _HermesCliMetaFinder(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname: str, path=None, target=None):
        if fullname.startswith("hermes_cli."):
            sub = fullname[len("hermes_cli."):]
            aro_name = f"aro_cli.{sub}"
            spec = importlib.machinery.ModuleSpec(fullname, _HermesToAroCliLoader(aro_name))
            try:
                target_spec = importlib.util.find_spec(aro_name)
                if target_spec:
                    spec.origin = target_spec.origin
                if target_spec and target_spec.submodule_search_locations is not None:
                    spec.submodule_search_locations = []
            except Exception:
                pass
            return spec
        return None


for _f in sys.meta_path:
    if isinstance(_f, _HermesCliMetaFinder):
        break
else:
    sys.meta_path.insert(0, _HermesCliMetaFinder())


def __getattr__(name: str):
    # Names the star import skips (``__version__``, private helpers) still come from aro_cli.
    import aro_cli

    return getattr(aro_cli, name)
