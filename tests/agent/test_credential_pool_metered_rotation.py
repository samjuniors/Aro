"""CW-14: a subscription (OAuth) credential that hits its limit must not move the chat onto a metered API key
silently. By default the rotation still happens but the turn carries a visible billing notice; with
``credential_pool_allow_metered_rotation: false`` in the profile's config.yaml the pool never selects the key.
Real pool, real recovery helper, real config loader against the test's temp HERMES_HOME."""

import os
import time
from pathlib import Path

from agent.agent_runtime_helpers import recover_with_credential_pool
from agent.credential_pool import CredentialPool, PooledCredential

_BASE = "https://api.anthropic.com"


def _entry(entry_id, label, *, priority, auth_type, token):
    raw = {"id": entry_id, "label": label, "auth_type": auth_type, "priority": priority,
           "access_token": token, "base_url": _BASE, "source": "manual"}
    if auth_type == "oauth":
        raw["refresh_token"] = f"rt-{entry_id}"
        raw["expires_at_ms"] = int((time.time() + 30 * 86400) * 1000)
    return PooledCredential.from_dict("anthropic", raw)


def _pool():
    return CredentialPool(provider="anthropic", entries=[
        _entry("sub00000", "max-subscription", priority=0, auth_type="oauth", token="sk-ant-oat01-SUB"),
        _entry("key00000", "work-api-key", priority=1, auth_type="api_key", token="sk-ant-api03-KEY"),
    ])


class _Agent:
    provider, model, base_url = "anthropic", "claude-opus-5", _BASE
    _fallback_activated = False

    def __init__(self, pool):
        self._credential_pool = pool
        first = pool.select()
        self._credential_pool_entry_id, self.api_key = first.id, first.runtime_api_key
        self.diagnostics = []

    def _swap_credential(self, entry):
        self.api_key, self._credential_pool_entry_id = entry.runtime_api_key, entry.id
        return True

    def _buffer_diagnostic_status(self, text):
        self.diagnostics.append(text)

    def _is_entitlement_failure(self, error_context, status_code):
        return False


def _hit_limit(agent):
    ctx = {"message": "rate limited"}
    recover_with_credential_pool(agent, status_code=429, has_retried_429=False, error_context=ctx)
    return recover_with_credential_pool(agent, status_code=429, has_retried_429=True, error_context=ctx)[0]


def _write_config(text):
    Path(os.environ["HERMES_HOME"], "config.yaml").write_text(text, encoding="utf-8")


def test_subscription_to_api_key_rotation_tells_the_user():
    agent = _Agent(_pool())
    assert agent.api_key == "sk-ant-oat01-SUB"
    assert _hit_limit(agent) and agent.api_key == "sk-ant-api03-KEY"
    notices = getattr(agent, "_pending_fallback_notice", None) or []
    assert any("metered" in n and "work-api-key" in n for n in notices), notices

    # Same billing class (key → key): no billing notice.
    keys = CredentialPool(provider="anthropic", entries=[
        _entry("key00001", "key-a", priority=0, auth_type="api_key", token="sk-ant-api03-A"),
        _entry("key00002", "key-b", priority=1, auth_type="api_key", token="sk-ant-api03-B"),
    ])
    same = _Agent(keys)
    assert _hit_limit(same) and same.api_key == "sk-ant-api03-B"
    assert not getattr(same, "_pending_fallback_notice", None)


def test_config_false_keeps_subscription_pool_off_the_api_key():
    _write_config("credential_pool_allow_metered_rotation: false\n")
    pool = _pool()
    agent = _Agent(pool)
    assert _hit_limit(agent) is False
    assert agent.api_key == "sk-ant-oat01-SUB"
    # A new session (cron tick, gateway rebuild) on the benched pool does not start on the key either.
    assert pool.select() is None

    _write_config("credential_pool_allow_metered_rotation: true\n")
    assert pool.select().id == "key00000"
