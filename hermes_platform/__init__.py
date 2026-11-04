"""Hermes platform compatibility facade.

Redirects all imports from hermes_platform.* to aro_platform.*
with full module identity preservation.
"""

from __future__ import annotations

import importlib
import importlib.abc
import importlib.machinery
import importlib.util
import sys

import aro_platform as _target

class _HermesToAroPlatformLoader(importlib.abc.Loader):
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


class _HermesPlatformMetaFinder(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname: str, path=None, target=None):
        if fullname.startswith("hermes_platform."):
            sub = fullname[len("hermes_platform."):]
            aro_name = f"aro_platform.{sub}"
            spec = importlib.machinery.ModuleSpec(fullname, _HermesToAroPlatformLoader(aro_name))
            try:
                target_spec = importlib.util.find_spec(aro_name)
                if target_spec and target_spec.submodule_search_locations is not None:
                    spec.submodule_search_locations = []
            except Exception:
                pass
            return spec
        return None


for _f in sys.meta_path:
    if isinstance(_f, _HermesPlatformMetaFinder):
        break
else:
    sys.meta_path.insert(0, _HermesPlatformMetaFinder())
