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
    test_home = tmp_path / ".olyqa"
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("ARO_HOME", str(test_home))

    assert display_aro_home(test_home) == "~/.olyqa"



@pytest.mark.parametrize("platform", ["linux", "win32"])
def test_default_home_is_olyqa_and_an_updated_legacy_install_keeps_aro(platform, monkeypatch, tmp_path):
    """New installs use ~/.olyqa; an in-place-updated pre-1.0.0 install keeps ~/.aro until ~/.olyqa exists."""
    from aro_cli import _startup_fast

    monkeypatch.setattr(aro_constants.sys, "platform", platform)
    monkeypatch.setattr(Path, "home", staticmethod(lambda: tmp_path))
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.delenv("ARO_DATA_DIR_SUFFIX", raising=False)
    monkeypatch.delenv("HERMES_DATA_DIR_SUFFIX", raising=False)
    new = tmp_path / ("olyqa" if platform == "win32" else ".olyqa")
    old = tmp_path / ("aro" if platform == "win32" else ".aro")

    def both() -> Path:
        result = aro_constants._get_platform_default_hermes_home()
        assert str(result) == _startup_fast.default_home_str()
        return result

    assert both() == new
    old.mkdir()
    assert both() == new  # an empty ~/.aro is not a home
    (old / "config.yaml").write_text("x: 1\n", encoding="utf-8")
    assert both() == old
    new.mkdir()
    assert both() == new
