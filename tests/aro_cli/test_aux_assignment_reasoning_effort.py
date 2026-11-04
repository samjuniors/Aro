"""Desktop Settings → Model → Auxiliary can set a task's reasoning effort (#89259, salvage #90649).

``POST /api/model/set`` carries ``reasoning_effort`` for an auxiliary task: omitted → the task's
override is left alone; explicit null → cleared (inherit); a level → set. Runtime reads it from
``auxiliary.<task>.reasoning_effort`` (``agent/auxiliary_client.py``).
"""

from pathlib import Path

import hermes_yaml as yaml
import pytest
from fastapi import HTTPException

from hermes_cli.web_server_config import _UNSET, _apply_aux_assignment_sync


def test_auxiliary_read_apply_preserves_effort_semantics_and_profile_isolation(tmp_path, monkeypatch):
    from agent import secret_scope
    from starlette.testclient import TestClient
    from hermes_constants import get_hermes_home

    root = tmp_path / ".hermes"
    cases = {
        "vision": (False, "none"), "compression": (" disabled ", "none"),
        "skills_hub": (" HIGH ", "high"), "approval": (None, None),
        "mcp": ("", None), "title_generation": ("vendor-special", "vendor-special"),
        "review": ({"enabled": False}, "none"), "triage_specifier": (" FALSE ", "none"),
        "kanban_decomposer": ("none", "none"), "profile_describer": (" LOW ", "low"),
        "curator": (0, "0"),
    }
    homes = {"default": root, "alpha": root / "profiles" / "alpha", "beta": root / "profiles" / "beta"}
    for name, home in homes.items():
        home.mkdir(parents=True)
        aux = {task: {"provider": "custom", "model": "m1", "reasoning_effort": raw}
               for task, (raw, _) in cases.items()}
        if name == "beta":
            aux["vision"]["reasoning_effort"] = "high"
        (home / "config.yaml").write_text(yaml.safe_dump({"auxiliary": aux, "sentinel": name}), encoding="utf-8")
        (home / ".env").write_text("", encoding="utf-8")
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setenv("HERMES_HOME", str(root))
    from hermes_cli import web_server

    previous = secret_scope.is_multiplex_active()
    secret_scope.set_multiplex_active(True)
    ambient = get_hermes_home()
    client = TestClient(web_server.app, headers={web_server._SESSION_HEADER_NAME: web_server._SESSION_TOKEN})
    before = {name: (home / "config.yaml").read_bytes() for name, home in homes.items()}
    try:
        for name in ("alpha", "beta", "alpha"):
            response = client.get("/api/model/auxiliary", params={"profile": name})
            assert response.status_code == 200, response.text
            rows = {row["task"]: row for row in response.json()["tasks"]}
            expected = {task: effort for task, (_, effort) in cases.items()}
            if name == "beta":
                expected["vision"] = "high"
            assert {task: rows[task]["reasoning_effort"] for task in cases} == expected
            assert {key: (home / "config.yaml").read_bytes() for key, home in homes.items()} == before

        assignment = {"scope": "auxiliary", "task": "vision", "provider": "custom",
                      "model": "m2", "confirm_expensive_model": True}
        # Apply the readback; then omit effort; only explicit null may clear it.
        for effort in (rows["vision"]["reasoning_effort"], _UNSET, None):
            body = assignment if effort is _UNSET else {**assignment, "reasoning_effort": effort}
            response = client.post("/api/model/set", params={"profile": "alpha"}, json=body)
            assert response.status_code == 200, response.text
            stored = yaml.safe_load((homes["alpha"] / "config.yaml").read_text(encoding="utf-8"))
            vision = stored["auxiliary"]["vision"]
            if effort is None:
                assert "reasoning_effort" not in vision
            else:
                assert vision["reasoning_effort"] == "none"
            assert vision["model"] == "m2" and stored["sentinel"] == "alpha"
            assert stored["auxiliary"]["skills_hub"]["reasoning_effort"] == " HIGH "
            assert (homes["beta"] / "config.yaml").read_bytes() == before["beta"]
            assert (root / "config.yaml").read_bytes() == before["default"]
    finally:
        client.close()
        secret_scope.set_multiplex_active(previous)
        assert get_hermes_home() == ambient


@pytest.fixture
def saved(monkeypatch):
    store: dict = {}
    monkeypatch.setattr("hermes_cli.config.save_config", lambda cfg: store.update(cfg))
    return store


def test_reasoning_effort_field_semantics_omitted_null_and_level(saved):
    cfg = {"auxiliary": {"vision": {"provider": "openrouter", "model": "m1", "reasoning_effort": "low"}}}

    # A plain provider/model re-assignment leaves an existing override alone.
    _apply_aux_assignment_sync(cfg, "openrouter", "m2", "vision", "", "")
    assert cfg["auxiliary"]["vision"] == {"provider": "openrouter", "model": "m2", "reasoning_effort": "low"}

    # A level sets it (canonicalised) and the response echoes it; a disable is stored as the explicit "none".
    out = _apply_aux_assignment_sync(cfg, "openrouter", "m2", "vision", "", "", reasoning_effort="HIGH")
    assert cfg["auxiliary"]["vision"]["reasoning_effort"] == "high" and out["reasoning_effort"] == "high"
    _apply_aux_assignment_sync(cfg, "openrouter", "m2", "vision", "", "", reasoning_effort="disabled")
    assert cfg["auxiliary"]["vision"]["reasoning_effort"] == "none"

    # Explicit null clears only this task's key; siblings and the pick survive.
    cfg["auxiliary"]["compression"] = {"provider": "openrouter", "model": "m3", "reasoning_effort": "max"}
    _apply_aux_assignment_sync(cfg, "openrouter", "m2", "vision", "", "", reasoning_effort=None)
    assert "reasoning_effort" not in cfg["auxiliary"]["vision"]
    assert cfg["auxiliary"]["vision"]["model"] == "m2"
    assert cfg["auxiliary"]["compression"]["reasoning_effort"] == "max"
    assert saved["auxiliary"] == cfg["auxiliary"]


def test_unknown_level_is_rejected_and_reset_clears_overrides(saved):
    cfg = {"auxiliary": {"vision": {"provider": "openrouter", "model": "m1"}}}
    with pytest.raises(HTTPException) as exc:
        _apply_aux_assignment_sync(cfg, "openrouter", "m1", "vision", "", "", reasoning_effort="turbo")
    assert exc.value.status_code == 400 and "reasoning_effort" in exc.value.detail
    assert "reasoning_effort" not in cfg["auxiliary"]["vision"]

    cfg["auxiliary"]["vision"]["reasoning_effort"] = "high"
    _apply_aux_assignment_sync(cfg, "", "", "__reset__", "", "", reasoning_effort=_UNSET)
    assert all("reasoning_effort" not in slot for slot in cfg["auxiliary"].values())
