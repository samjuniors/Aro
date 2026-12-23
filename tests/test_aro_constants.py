"""Tests for aro_constants module and ARO_HOME dual resolution."""

import os
from pathlib import Path
import pytest

import aro_constants
from aro_constants import (
    get_aro_home,
    get_process_aro_home,
    get_hermes_home,
    get_process_hermes_home,
    display_aro_home,
    aro_home_key,
)


def test_aro_constants_exports_match():
    """Verify aro_constants exposes identical functions and aliases."""
    assert get_aro_home == get_hermes_home
    assert get_process_aro_home == get_process_hermes_home


def test_aro_home_env_precedence(monkeypatch, tmp_path):
    """Verify ARO_HOME takes precedence over HERMES_HOME."""
    aro_home = tmp_path / "custom_aro_home"
    hermes_home = tmp_path / "custom_hermes_home"
    aro_home.mkdir()
    hermes_home.mkdir()

    monkeypatch.setenv("HERMES_HOME", str(hermes_home))
    monkeypatch.setenv("ARO_HOME", str(aro_home))

    assert get_process_aro_home() == aro_home
    assert get_process_hermes_home() == aro_home

    monkeypatch.delenv("ARO_HOME")
    assert get_process_aro_home() == hermes_home
    assert get_process_hermes_home() == hermes_home


def test_display_aro_home(monkeypatch, tmp_path):
    """Verify display_aro_home formats as posix-style relative home."""
    test_home = tmp_path / ".aro"
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("ARO_HOME", str(test_home))

    assert display_aro_home(test_home) == "~/.aro"

