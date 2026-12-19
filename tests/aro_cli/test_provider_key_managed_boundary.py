"""Real managed-empty profile policy and unaffected provider contract (no network)."""

import os

import pytest

from aro_cli.provider_key_legacy_policy import ManagedOpenAIRouteUnavailable, revoke_openai_legacy_slot


def test_routed_dotenv_and_child_env_filter_after_all_overlays(tmp_path, monkeypatch):
    from agent.secret_scope import current_secret_scope, get_secret, set_multiplex_context, reset_multiplex_context
    from aro_cli.config import save_env_value
    from gateway.run import _profile_runtime_scope
    from tools.environments.local import build_subprocess_env, served_profile_child_env
    from tools.mcp_tool_config import _build_safe_env

    a, b, admin = (tmp_path / name for name in ("a", "b", "admin"))
    for path in (a, b, admin):
        path.mkdir()
    (a / ".env").write_text("OPENAI_API_KEY_A=synthetic-a\nANTHROPIC_API_KEY=synthetic-anthropic-a\n")
    (b / ".env").write_text("openai_api_key_b=synthetic-retired\nANTHROPIC_API_KEY=synthetic-anthropic-b\n")
    (admin / ".env").write_text("OPENAI_API_KEY=synthetic-admin\nOPENAI_API_KEY_B=synthetic-admin\n")
    revoke_openai_legacy_slot(b)
    monkeypatch.setenv("HERMES_MANAGED_DIR", str(admin))
    monkeypatch.setenv("HERMES_HOME", str(a))
    monkeypatch.setenv("OPENAI_API_KEY_B", "synthetic-inherited")
    overlay = {"OPENAI_API_KEY_B": "synthetic-override", "SEC01_LABEL": "kept"}
    multi = set_multiplex_context(True)
    try:
        for home in (a, b, a):
            with _profile_runtime_scope(home, hydrate_secrets=False):
                assert get_secret("ANTHROPIC_API_KEY") == f"synthetic-anthropic-{home.name}"
                assert get_secret("OPENAI_API_KEY_B") == ("synthetic-admin" if home == a else None)
                if home == b:
                    assert not any(k.upper().startswith("OPENAI_API_KEY") for k in current_secret_scope())
                    for child in (
                        build_subprocess_env(scrub_secrets=False, extra=overlay),
                        served_profile_child_env(base={**os.environ, **overlay}, inherit_credentials=True),
                        _build_safe_env(overlay),
                    ):
                        assert "OPENAI_API_KEY_B" not in child
                        assert child["SEC01_LABEL"] == "kept"
                    with pytest.raises(ValueError, match="managed by OLYQA"):
                        save_env_value("OPENAI_API_KEY_UNUSED", "synthetic-refused")
    finally:
        reset_multiplex_context(multi)


def test_inference_refuses_legacy_paths_without_disabling_independent_credentials(tmp_path, monkeypatch):
    from agent.auxiliary_client import _get_cached_client, resolve_provider_client, resolve_vision_provider_client
    from agent.credential_pool import load_pool
    from aro_cli.auth import AuthError, resolve_api_key_provider_credentials, resolve_provider
    from aro_cli.runtime_provider import resolve_runtime_provider, resolve_runtime_with_fallback

    monkeypatch.setenv("HERMES_HOME", str(tmp_path))
    monkeypatch.setenv("OPENAI_API_KEY", "synthetic-inherited")
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-v1-synthetic-independent")
    (tmp_path / ".env").write_text("OPENAI_API_KEY=synthetic-retired\nALTERNATE_KEY=synthetic-retired\n"
                                  "ANTHROPIC_API_KEY=sk-ant-api03-synthetic-independent\n")
    (tmp_path / "config.yaml").write_text("model:\n  provider: anthropic\n  key_env: ALTERNATE_KEY\n")
    (tmp_path / "auth.json").write_text('{"credential_pool":{"openai-api":[{"id":"legacy",'
                                        '"source":"manual","access_token":"synthetic-retired"}]}}')
    revoke_openai_legacy_slot(tmp_path)
    for provider in ("openai", "openai-api", "custom:alternate", "azure-foundry", "auto"):
        for resolve in (lambda: resolve_runtime_provider(requested=provider),
                        lambda: resolve_provider_client(provider), lambda: _get_cached_client(provider),
                        lambda: resolve_vision_provider_client(provider)):
            with pytest.raises(ManagedOpenAIRouteUnavailable):
                resolve()
    with pytest.raises(ManagedOpenAIRouteUnavailable):
        load_pool("openai-api")
    with pytest.raises(ManagedOpenAIRouteUnavailable):
        resolve_runtime_provider(requested="anthropic", explicit_api_key="synthetic-retired")
    assert not resolve_api_key_provider_credentials("openai-api")["api_key"]
    assert resolve_provider("openai-codex") == "openai-codex"
    assert resolve_runtime_provider(requested="anthropic")["api_key"] == "sk-ant-api03-synthetic-independent"
    assert resolve_runtime_provider(requested="openrouter")["api_key"] == "sk-or-v1-synthetic-independent"
    fallback, entry = resolve_runtime_with_fallback({"fallback_providers": [
        {"provider": "openai-api", "model": "synthetic-legacy", "key_env": "ALTERNATE_KEY"},
        {"provider": "anthropic", "model": "synthetic-independent"},
    ]}, requested="zai")
    assert (fallback["provider"], entry["model"]) == ("anthropic", "synthetic-independent")
    monkeypatch.setenv("OPENROUTER_API_KEY", "synthetic-retired")
    with pytest.raises(AuthError, match="independent OpenRouter credential"):
        resolve_runtime_provider(requested="openrouter")
