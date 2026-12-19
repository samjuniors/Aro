"""Tests for OLYQA's optional optimistic desktop config preconditions."""

import pytest

from aro_cli.config_write_guard import (
    ConfigWriteConflict,
    InvalidConfigPrecondition,
    assert_config_expected_fields,
)


def check(config, *items):
    assert_config_expected_fields(config, list(items))


def test_matching_dirty_fields_allow_unrelated_external_changes():
    current = {
        "approvals": {"mode": "manual", "timeout": 90},
        "model": "updated-by-cli",
        "providers": {"private": {"api_key": "keep-secret"}},
    }
    check(current, {"path": ["approvals", "mode"], "present": True, "value": "manual"})


def test_changed_dirty_field_is_rejected_without_disclosing_old_value():
    secret = "sensitive-credential-sentinel"
    with pytest.raises(ConfigWriteConflict) as caught:
        check(
            {"providers": {"private": {"api_key": secret}}},
            {"path": ["providers", "private", "api_key"], "present": True, "value": "old"},
        )
    assert secret not in str(caught.value)
    assert "providers" not in str(caught.value)


def test_missing_is_distinct_from_null_and_false():
    check({}, {"path": ["one"], "present": False})
    check({"one": None}, {"path": ["one"], "present": True, "value": None})
    check({"one": False}, {"path": ["one"], "present": True, "value": False})

    with pytest.raises(ConfigWriteConflict):
        check({"one": None}, {"path": ["one"], "present": False})

    with pytest.raises(ConfigWriteConflict):
        check({"one": 1}, {"path": ["one"], "present": True, "value": True})


def test_extension_keys_containing_dots_are_not_split():
    check(
        {"integrations": {"source.one": {"enabled": True}}},
        {"path": ["integrations", "source.one", "enabled"], "present": True, "value": True},
    )


@pytest.mark.parametrize("bad", [
    {"path": [], "present": False},
    {"path": ["__proto__"], "present": False},
    {"path": ["constructor", "prototype"], "present": False},
    {"path": ["empty"], "present": "false"},
    {"path": ["foo"], "present": True},
    {"path": ["x"] * 33, "present": False},
    {"path": ["x" * 257], "present": False},
])
def test_invalid_preconditions_are_rejected(bad):
    with pytest.raises(InvalidConfigPrecondition):
        check({}, bad)


def test_duplicate_preconditions_fail_closed():
    entry = {"path": ["approvals", "mode"], "present": False}
    with pytest.raises(InvalidConfigPrecondition):
        check({}, entry, entry)


def test_precondition_count_is_bounded():
    with pytest.raises(InvalidConfigPrecondition):
        assert_config_expected_fields(
            {},
            [{"path": ["custom", str(i)], "present": False} for i in range(25_001)],
        )
