"""Aro CLI - Unified command-line interface for Aro Agent.

Aro-native CLI package forwarding to and extending core hermes_cli implementations
with complete module identity preservation across all submodules.
"""

import importlib
import importlib.abc
import importlib.machinery
import importlib.util
import sys

from hermes_cli import *
from hermes_cli import (
    __release_date__,
    _ensure_utf8,
)


class _AroToHermesCliLoader(importlib.abc.Loader):
    def __init__(self, target_name: str) -> None:
        self.target_name = target_name

    def create_module(self, spec):
        return None

    def exec_module(self, module):
        mod = importlib.import_module(self.target_name)
        sys.modules[module.__name__] = mod
        parts = module.__name__.split(".")
        parent_name = ".".join(parts[:-1])
        if parent_name in sys.modules:
            setattr(sys.modules[parent_name], parts[-1], mod)


class _AroCliMetaFinder(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname: str, path=None, target=None):
        if fullname.startswith("aro_cli."):
            sub = fullname[len("aro_cli."):]
            hermes_name = f"hermes_cli.{sub}"
            spec = importlib.machinery.ModuleSpec(fullname, _AroToHermesCliLoader(hermes_name))
            try:
                target_spec = importlib.util.find_spec(hermes_name)
                if target_spec and target_spec.submodule_search_locations is not None:
                    spec.submodule_search_locations = []
            except Exception:
                pass
            return spec
        return None


for _f in sys.meta_path:
    if isinstance(_f, _AroCliMetaFinder):
        break
else:
    sys.meta_path.insert(0, _AroCliMetaFinder())
