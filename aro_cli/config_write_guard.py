"""OLYQA Settings optimistic, field-scoped config write preconditions.

This small module is independent of the dashboard and OLYQA UI. It compares
only edited paths against the effective config displayed by GET /api/config.
Unrelated CLI or agent edits remain preserved by the existing deep merge.

A precondition is not an authorization rule. Server policy still applies.
"""

from __future__ import annotations

import json
from typing import Any, Mapping, Sequence

from fastapi.encoders import jsonable_encoder


class ConfigWriteConflict(ValueError):
    """At least one setting changed since the editor read its baseline."""


class InvalidConfigPrecondition(ValueError):
    """Invalid or excessive client-supplied path preconditions."""


_MISSING = object()
_FORBIDDEN_PARTS = frozenset({"__proto__", "prototype", "constructor"})
# Match the desktop backup import limit so a valid import can be guarded atomically.
_MAX_EXPECTATIONS = 25_000
_MAX_DEPTH = 32
_MAX_KEY_LENGTH = 256


def _lookup(root: Mapping[str, Any], path: Sequence[str]) -> Any:
    node: Any = root

    for part in path:
        if not isinstance(node, dict) or part not in node:
            return _MISSING
        node = node[part]

    return node


def _json_comparable(value: Any) -> str:
    """Avoid Python's True == 1 and normalize like FastAPI's GET JSON."""
    return json.dumps(
        jsonable_encoder(value),
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
        allow_nan=False,
    )


def assert_config_expected_fields(
    current: Mapping[str, Any], expected_fields: Sequence[Mapping[str, Any]]
) -> None:
    """Fail closed when a dirty field no longer equals its original GET value.

    A missing path and an explicitly stored null are different. Array paths
    avoid collisions when extension keys contain dots. Error details contain
    neither field names nor values because config may contain credentials.
    """
    if len(expected_fields) > _MAX_EXPECTATIONS:
        raise InvalidConfigPrecondition("Too many configuration preconditions")

    seen: set[tuple[str, ...]] = set()

    for entry in expected_fields:
        path = entry.get("path")
        present = entry.get("present")
        if (
            not isinstance(path, list)
            or not path
            or len(path) > _MAX_DEPTH
            or any(
                not isinstance(part, str)
                or not part
                or len(part) > _MAX_KEY_LENGTH
                or part in _FORBIDDEN_PARTS
                for part in path
            )
            or not isinstance(present, bool)
            or (present and "value" not in entry)
        ):
            raise InvalidConfigPrecondition("Invalid configuration precondition")

        path_key = tuple(path)
        if path_key in seen:
            raise InvalidConfigPrecondition("Duplicate configuration precondition")
        seen.add(path_key)

        current_value = _lookup(current, path)
        is_present = current_value is not _MISSING
        if is_present != present:
            raise ConfigWriteConflict("Settings changed in another client; reload before saving")

        if present and _json_comparable(current_value) != _json_comparable(entry["value"]):
            raise ConfigWriteConflict("Settings changed in another client; reload before saving")
