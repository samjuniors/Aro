"""Resuming a chat whose saved model can no longer run (CW-11).

The stored provider was removed/renamed, or is still known but has no
credentials. Resume must neither hard-fail the chat forever nor silently send
the stored model to the profile's provider: it uses the profile default and
says so once. Exercises the real resolution chain against the temp HERMES_HOME.
"""

import json
import os

import pytest

from aro_cli.auth import AuthError

DEFAULT_MODEL = "openai/gpt-5"


@pytest.fixture
def profile(monkeypatch):
    home = os.environ["HERMES_HOME"]
    with open(os.path.join(home, "config.yaml"), "w") as fh:
        fh.write(f"model:\n  provider: openrouter\n  default: {DEFAULT_MODEL}\n")
    for key in ("ANTHROPIC_API_KEY", "ANTHROPIC_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test")
    return home


def _resume_runtime(row):
    from tui_gateway import server
    overrides = server._stored_session_runtime_overrides(row)
    return server._resolve_agent_model_runtime(overrides.get("model_override"), overrides.get("provider_override"))


@pytest.mark.parametrize("row", [
    # Removed custom provider with an endpoint snapshot.
    {"model": "my-local-model", "billing_provider": "custom:gone",
     "model_config": json.dumps({"provider": "custom:gone", "base_url": "http://127.0.0.1:9/v1"})},
    # Known provider, signed out.
    {"model": "claude-sonnet-4-5", "billing_provider": "anthropic",
     "model_config": json.dumps({"provider": "anthropic"})},
], ids=["removed-provider", "no-credentials"])
def test_unavailable_saved_model_resumes_on_profile_default_with_notice(profile, row):
    model, runtime = _resume_runtime(row)

    assert (model, runtime["provider"]) == (DEFAULT_MODEL, "openrouter")
    assert runtime["base_url"] != "http://127.0.0.1:9/v1"
    notice = runtime["_fallback_notice"]
    assert row["model"] in notice and DEFAULT_MODEL in notice


def test_resume_keeps_original_error_when_default_cannot_run_either(profile):
    with open(os.path.join(profile, "config.yaml"), "w") as fh:
        fh.write("model:\n  provider: anthropic\n  default: claude-sonnet-4-5\n")

    with pytest.raises(AuthError, match="dead-provider"):
        _resume_runtime({"model": "foo-1", "billing_provider": "dead-provider",
                         "model_config": json.dumps({"provider": "dead-provider"})})
