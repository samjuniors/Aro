"""The one shared-metrics switch, read and written the same way by every surface.

Two keys in the profile's config.yaml: ``telemetry.shared_metrics.enabled`` (count locally) and
``.send`` (upload to the user's own ``.endpoint``; OLYQA has no telemetry service). Nothing asks
about either: both are off until the user turns them on, with ``olyqa setup telemetry`` or by hand.
"""

from __future__ import annotations

from typing import Any


def _section(cfg: Any) -> dict:
    telemetry = cfg.get("telemetry") if isinstance(cfg, dict) else None
    section = telemetry.get("shared_metrics") if isinstance(telemetry, dict) else None
    return section if isinstance(section, dict) else {}


def consent_state(raw_cfg: Any) -> dict:
    """``{enabled, send, decided}`` from a RAW config mapping (no defaults merged)."""
    section = _section(raw_cfg)
    enabled = section.get("enabled") is True
    return {
        "enabled": enabled,
        "send": enabled and section.get("send") is True,
        "decided": "enabled" in section or "send" in section,
    }


def _set_answer(target: dict, enabled: bool, send: bool) -> None:
    telemetry = target.get("telemetry")
    if not isinstance(telemetry, dict):
        telemetry = target["telemetry"] = {}
    section = telemetry.get("shared_metrics")
    if not isinstance(section, dict):
        section = telemetry["shared_metrics"] = {}
    section["enabled"], section["send"] = enabled, send


def save_consent(enabled: bool, send: bool, config: dict | None = None) -> None:
    """Write both keys into the user's raw config.yaml now. ``save_config`` strips values equal
    to the shipped defaults, so an explicit "off" saved through it would vanish. ``config`` (a caller's in-memory copy, e.g. the
    wizard's) gets the same answer so its later save agrees. Sending cannot outlive collection."""
    from aro_cli.config import (
        _write_user_config, get_config_path, is_managed, managed_error, require_readable_config_before_write,
    )
    from aro_cli.setup import _record_send_consent_change

    if is_managed():
        managed_error("save configuration")
        return
    send = enabled and send
    config_path = get_config_path()
    user_config = require_readable_config_before_write(config_path)
    _set_answer(user_config, enabled, send)
    _write_user_config(config_path, user_config)
    if config is not None:
        _set_answer(config, enabled, send)
    # Unconditional: a send key already false may still have an open consent window.
    _record_send_consent_change(enabled=send)
