"""computer_use launch_app: the only way to open an app that is not running (Windows Start key does nothing in
background delivery)."""
import json

from tools.computer_use import tool as cu_tool
from tools.computer_use.schema import COMPUTER_USE_SCHEMA


def test_launch_app_is_in_the_action_enum():
    assert "launch_app" in COMPUTER_USE_SCHEMA["parameters"]["properties"]["action"]["enum"]


def test_launch_app_passes_app_name_and_needs_approval():
    backend = cu_tool._NoopBackend()
    out = json.loads(cu_tool._dispatch(backend, "launch_app", {"app": "Notepad"}))
    assert out["ok"] is True and out["name"] == "Notepad"
    assert backend.calls == [("launch_app", {"name": "Notepad"})]
    assert cu_tool._ACTIONS["launch_app"].destructive


def test_launch_app_requires_app():
    out = json.loads(cu_tool._dispatch(cu_tool._NoopBackend(), "launch_app", {}))
    assert "requires `app`" in out["error"]


def test_launch_app_reports_driver_failure():
    class Boom(cu_tool._NoopBackend):
        def launch_app(self, **kw):
            raise RuntimeError("no such app")
    out = json.loads(cu_tool._dispatch(Boom(), "launch_app", {"app": "Nope"}))
    assert out["ok"] is False and "no such app" in out["error"]
