"""Tests for aro_constants_scratch and backward compatibility alias."""

import sys
import aro_constants_scratch
import hermes_constants_scratch


def test_aro_constants_scratch_identity():
    assert aro_constants_scratch is hermes_constants_scratch
    assert sys.modules["aro_constants_scratch"] is sys.modules["hermes_constants_scratch"]


def test_aro_constants_scratch_functions():
    assert hasattr(aro_constants_scratch, "subtree_touched_since")
    assert callable(aro_constants_scratch.subtree_touched_since)
    assert hasattr(aro_constants_scratch, "prune_idle_entries")
    assert callable(aro_constants_scratch.prune_idle_entries)

