"""Profile-scoped route for the Windows worker's protected OpenAI slot."""


def _pipe_request_openai() -> str | None:
    from tui_gateway.provider_key_pipe import ProviderKeyUnavailable, current_provider_key_pipe
    from hermes_constants import get_hermes_home

    pipe = current_provider_key_pipe()
    if pipe is None:
        return None
    try:
        return pipe.request("OPENAI_API_KEY", get_hermes_home())
    except ProviderKeyUnavailable:
        return None


def has_protected_openai_key() -> bool:
    """True when the owned Electron pipe currently holds an OpenAI key for the active home."""
    return bool(_pipe_request_openai())


def resolve_protected_openai(model, requested, overrides):
    from tui_gateway.provider_key_pipe import ProviderKeyUnavailable, current_provider_key_pipe

    pipe = current_provider_key_pipe()
    if pipe is None:
        return None

    from aro_cli.runtime_provider import (
        _configured_or_fallback_api_mode, _raise_if_provider_disabled, _runtime, resolve_requested_provider,
    )

    if resolve_requested_provider(requested) != "openai-api":
        return None

    from aro_cli.config import load_config
    from agent.protected_openai_http import OPENAI_DIRECT_BASE, ProtectedOpenAIKey
    from agent.secret_scope import get_secret_str
    from hermes_constants import get_hermes_home

    _raise_if_provider_disabled("openai-api")
    cfg = load_config()
    model_cfg = cfg.get("model")
    model_cfg = model_cfg if isinstance(model_cfg, dict) else {}
    provider_cfg = (cfg.get("providers") or {}).get("openai-api") if isinstance(cfg.get("providers"), dict) else {}
    provider_cfg = provider_cfg if isinstance(provider_cfg, dict) else {}
    urls = (model_cfg.get("base_url"), provider_cfg.get("base_url"), overrides.get("base_url"),
            get_secret_str("OPENAI_BASE_URL", ""))
    if (any(url and str(url).rstrip("/") != OPENAI_DIRECT_BASE for url in urls)
            or overrides.get("api_key") or model_cfg.get("api_key") or provider_cfg.get("api_key")):
        raise ValueError("Protected OpenAI authentication cannot be used with endpoint or credential overrides.")

    def read():
        # Use the current turn's profile; the pipe checks it against the launch home.
        try:
            return pipe.request("OPENAI_API_KEY", get_hermes_home())
        except ProviderKeyUnavailable:
            return None

    # Construct directly from the typed capability; a caller-supplied string is
    # never a signal to bypass the ordinary resolver's retirement policy.
    mode = overrides.get("api_mode") or _configured_or_fallback_api_mode(
        "openai-api", model_cfg, OPENAI_DIRECT_BASE, model or model_cfg.get("default", ""),
        opencode_by_model=True,
    )
    if mode not in {"chat_completions", "codex_responses"}:
        raise ValueError("Protected OpenAI authentication requires direct OpenAI inference.")
    return _runtime("openai-api", mode, OPENAI_DIRECT_BASE, ProtectedOpenAIKey(read),
                    source="protected-vault", requested_provider="openai-api", credential_pool=None)
