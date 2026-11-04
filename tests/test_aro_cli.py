"""Tests for aro_cli package wrapper and submodule dual-resolution identity."""

import sys
import pytest


def test_aro_cli_main_callable():
    import aro_cli.main
    assert hasattr(aro_cli.main, "main")
    assert callable(aro_cli.main.main)


def test_aro_cli_submodule_identity_config():
    import aro_cli.config as aro_cfg
    import hermes_cli.config as hermes_cfg
    assert aro_cfg is hermes_cfg
    assert sys.modules["aro_cli.config"] is sys.modules["hermes_cli.config"]


def test_aro_cli_submodule_identity_auth():
    import aro_cli.auth as aro_auth
    import hermes_cli.auth as hermes_auth
    assert aro_auth is hermes_auth
    assert sys.modules["aro_cli.auth"] is sys.modules["hermes_cli.auth"]


def test_aro_cli_submodule_identity_gateway():
    import aro_cli.gateway as aro_gw
    import hermes_cli.gateway as hermes_gw
    assert aro_gw is hermes_gw
    assert sys.modules["aro_cli.gateway"] is sys.modules["hermes_cli.gateway"]


def test_aro_cli_nested_submodule_identity():
    import aro_cli.web_routers.actions as aro_actions
    import hermes_cli.web_routers.actions as hermes_actions
    assert aro_actions is hermes_actions
    assert sys.modules["aro_cli.web_routers.actions"] is sys.modules["hermes_cli.web_routers.actions"]


def test_aro_cli_package_attribute_access():
    import aro_cli
    import aro_cli.config
    assert hasattr(aro_cli, "config")
    assert aro_cli.config is sys.modules["hermes_cli.config"]
