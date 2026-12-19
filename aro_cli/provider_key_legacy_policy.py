"""Profile-local revocation of the legacy OpenAI dotenv credential route.

This marker is a deny signal, never proof of vault ownership or of a key.
The Electron DPAPI store independently verifies ownership and key material.
"""
from collections.abc import MutableMapping
from pathlib import Path

OPENAI_SLOT = "OPENAI_API_KEY"
_MARKER = ".aro-openai-key-managed"
_TAG = b"aro-openai-key-managed-v1\n"
LEGACY_WRITE_REFUSAL = "This OpenAI key is managed by OLYQA's Windows credential vault."
PROFILE_TRANSFER_REFUSAL = (
    "This operation cannot copy or replace a profile managed by OLYQA's Windows credential "
    "vault. Keep the existing profile, or use a fresh profile and configure its credential separately."
)
_LOCAL_PROVIDER_STATE = {
    _MARKER,
    ".env.write.lock",
    ".profile-reader.lock",
    ".profile-reader-claims",
    "provider-keys-v1",
}


def is_provider_key_runtime_path(parts: tuple[str, ...]) -> bool:
    """The deny marker, lock, and Electron vault store are not portable data."""
    return any(part.split(":", 1)[0].rstrip(" .").casefold() in _LOCAL_PROVIDER_STATE for part in parts)


def require_unmanaged_profile(home: Path) -> None:
    if legacy_slot_revoked(home, OPENAI_SLOT):
        raise ValueError(PROFILE_TRANSFER_REFUSAL)


def legacy_slot_revoked(home: Path, key: str) -> bool:
    if not is_retired_openai_env_name(key):
        return False
    try:
        (home / _MARKER).lstat()
    except FileNotFoundError:
        return False
    except OSError:
        pass  # Unknown or unreadable state must not authorize plaintext writes.
    return True


def is_retired_openai_env_name(key: str) -> bool:
    """The canonical credential name and its profile-suffixed forms."""
    upper = key.upper()
    return upper == OPENAI_SLOT or upper.startswith(f"{OPENAI_SLOT}_")


def strip_revoked_openai_env(home: Path, env: MutableMapping[str, str]) -> None:
    """Filter after overlays; admin, passthrough and explicit child env cannot republish this slot."""
    if legacy_slot_revoked(home, OPENAI_SLOT):
        for name in tuple(env):
            if is_retired_openai_env_name(name):
                del env[name]


def managed_openai_profile() -> bool:
    from hermes_constants import get_hermes_home

    return legacy_slot_revoked(get_hermes_home(), OPENAI_SLOT)


class ManagedOpenAIRouteUnavailable(ValueError):
    """A route without access to the private vault cannot use legacy OpenAI auth."""


def refuse_legacy_openai_route(capability: str) -> None:
    if managed_openai_profile():
        raise ManagedOpenAIRouteUnavailable(
            f"{capability} is unavailable for this vault-managed profile. "
            "It cannot use the protected OpenAI credential."
        )


# Built-ins with an alternate or OpenAI-compatible credential path that hasn't
# been given an independent credential contract.
AMBIGUOUS_OPENAI_PROVIDERS = frozenset({"openai", "openai-api", "custom", "azure-foundry", "lmstudio"})


def require_independent_inference_provider(provider: str, *, has_override: bool = False) -> None:
    """Refuse automatic and custom credential discovery before consulting the ladder."""
    if not managed_openai_profile():
        return
    from aro_cli.auth import PROVIDER_REGISTRY, _PROVIDER_ALIASES

    canonical = _PROVIDER_ALIASES.get(provider, provider)
    if (has_override or canonical in AMBIGUOUS_OPENAI_PROVIDERS
            or (canonical != "openrouter" and canonical not in PROVIDER_REGISTRY)):
        raise ManagedOpenAIRouteUnavailable(
            "Automatic inference, custom endpoints and credential overrides are unavailable "
            "for this vault-managed profile. Select an explicit, independently authenticated provider."
        )


def revoke_openai_legacy_slot(home: Path) -> None:
    """Called only under the profile dotenv lock after verified vault readback."""
    if not legacy_slot_revoked(home, OPENAI_SLOT):
        # Imported here: ``utils`` pulls in YAML, and profile resolution must work under ``python -S``.
        from utils import atomic_write_bytes

        atomic_write_bytes(home / _MARKER, _TAG, mode=0o600, fsync_dir=True)
