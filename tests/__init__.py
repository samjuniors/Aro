"""Tests package for OLYQA Agent.

Provides compatibility redirection so legacy imports such as
`tests.hermes_cli` and `tests.hermes_state` resolve to `tests.aro_cli`
and `tests.aro_state` seamlessly without breaking existing references.
"""

from __future__ import annotations

import importlib
import importlib.abc
import importlib.machinery
import sys


class _AroTestLoader(importlib.abc.Loader):
    def __init__(self, target_name: str) -> None:
        self.target_name = target_name

    def create_module(self, spec):
        mod = importlib.import_module(self.target_name)
        sys.modules[spec.name] = mod
        return mod

    def exec_module(self, module):
        pass


class _AroTestFinder(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname: str, path, target=None):
        if fullname == "tests.hermes_cli":
            return importlib.machinery.ModuleSpec(fullname, _AroTestLoader("tests.aro_cli"))
        if fullname.startswith("tests.hermes_cli."):
            aro_name = "tests.aro_cli." + fullname[len("tests.hermes_cli."):]
            return importlib.machinery.ModuleSpec(fullname, _AroTestLoader(aro_name))
        if fullname == "tests.hermes_state":
            return importlib.machinery.ModuleSpec(fullname, _AroTestLoader("tests.aro_state"))
        if fullname.startswith("tests.hermes_state."):
            aro_name = "tests.aro_state." + fullname[len("tests.hermes_state."):]
            return importlib.machinery.ModuleSpec(fullname, _AroTestLoader(aro_name))
        if fullname == "tests.hermes_platform":
            return importlib.machinery.ModuleSpec(fullname, _AroTestLoader("tests.aro_platform"))
        if fullname.startswith("tests.hermes_platform."):
            aro_name = "tests.aro_platform." + fullname[len("tests.hermes_platform."):]
            return importlib.machinery.ModuleSpec(fullname, _AroTestLoader(aro_name))
        return None


for _finder in sys.meta_path:
    if isinstance(_finder, _AroTestFinder):
        break
else:
    sys.meta_path.insert(0, _AroTestFinder())
