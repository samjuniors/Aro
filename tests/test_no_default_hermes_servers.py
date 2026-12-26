"""Tripwire: OLYQA must not ship default outbound URLs to Hermes/Nous servers."""

from pathlib import Path

from aro_cli import telegram_managed_bot
from aro_cli import web_server_messaging
from tools import skills_hub_search
from tools import skills_sync_client

REPO_ROOT = Path(__file__).resolve().parent.parent


def test_default_sync_and_catalog_urls_are_blank():
    assert skills_sync_client.DEFAULT_SYNC_BASE_URL == ""
    assert skills_hub_search.HERMES_INDEX_URL == ""
    assert telegram_managed_bot.DEFAULT_API_URL == ""
    assert web_server_messaging._TELEGRAM_ONBOARDING_DEFAULT_URL == ""


def test_resolve_sync_base_url_returns_none_without_explicit_override(monkeypatch):
    monkeypatch.delenv("HERMES_SYNC_BASE_URL", raising=False)
    monkeypatch.setattr(skills_sync_client, "_sync_config", lambda _key: None)
    assert skills_sync_client.resolve_sync_base_url() is None


def test_desktop_hub_policy_and_plugin_catalog_have_no_hermes_defaults():
    hub_policy = (REPO_ROOT / "apps/desktop/electron/hub-iframe-policy.ts").read_text(encoding="utf-8")
    plugin_catalog = (REPO_ROOT / "apps/desktop/src/lib/plugin-catalog.ts").read_text(encoding="utf-8")
    backend_health = (REPO_ROOT / "apps/desktop/electron/backend-health.ts").read_text(encoding="utf-8")

    assert "hermes-agent.nousresearch.com" not in hub_policy
    assert "nousresearch.github.io" not in hub_policy
    assert "hermes-agent.nousresearch.com" not in plugin_catalog
    assert "portal.nousresearch.com" not in backend_health
    assert "discord.gg/NousResearch" not in backend_health
