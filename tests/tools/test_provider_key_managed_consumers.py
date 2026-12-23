"""Managed-empty routes refuse legacy configuration before SDK or subprocess use."""

import pytest

from aro_cli.provider_key_legacy_policy import ManagedOpenAIRouteUnavailable, revoke_openai_legacy_slot


def test_direct_consumers_do_not_recover_a_managed_empty_key(tmp_path, monkeypatch):
    from plugins.google_meet.process_manager import start
    from plugins.image_gen.openai import OpenAIImageGenProvider
    from plugins.memory.mem0._backend import OSSBackend
    from tools.delegate_tool_config import _resolve_delegation_credentials
    from tools.tool_backend_helpers import resolve_openai_audio_api_key
    from tools.transcription_cloud import _direct_openai_credentials, _transcribe_openai
    from tools.tts_streaming import OpenAIStreamer
    from tools.tts_tool_openai import _resolve_openai_audio_client_config
    from tools.voice_live import _resolve_credentials, resolve_gpt_live_status

    monkeypatch.setenv("HERMES_HOME", str(tmp_path))
    monkeypatch.setenv("OPENAI_API_KEY", "synthetic-retired")
    monkeypatch.setenv("VOICE_TOOLS_OPENAI_KEY", "synthetic-retired")
    (tmp_path / "config.yaml").write_text("tts:\n  openai:\n    api_key: synthetic-retired\n")
    revoke_openai_legacy_slot(tmp_path)

    for resolve in (
        _resolve_openai_audio_client_config,
        lambda: next(OpenAIStreamer({}, {"api_key": "synthetic-retired"}).stream("hi")),
        lambda: _direct_openai_credentials("synthetic-retired", ""),
        lambda: _resolve_credentials({"api_key": "synthetic-retired"}),
        lambda: _resolve_delegation_credentials({"api_key": "synthetic-retired"}, None),
        lambda: OSSBackend({"llm": {"provider": "openai", "config": {"api_key": "synthetic-retired"}}}),
    ):
        with pytest.raises(ManagedOpenAIRouteUnavailable, match="vault-managed profile"):
            resolve()
    assert not OpenAIStreamer.available()
    assert resolve_openai_audio_api_key() == ""
    assert not resolve_gpt_live_status()["available"]
    assert "vault-managed profile" in start("https://meet.google.com/abc-defg-hij")["error"]
    assert "vault-managed profile" in _transcribe_openai("unused", "whisper-1", api_key="synthetic-retired")["error"]
    assert not OpenAIImageGenProvider().is_available()
