import { normalizeProfileKey } from '@/store/profile'

/**
 * Settings is a view onto an actual remote/local gateway plus one profile.
 * An active-profile (unscoped) editor is a different draft when the active
 * gateway profile changes; a pinned explicit profile is not.
 */
export function settingsDraftIdentity(
  connectionId: string | null,
  requestedProfile: string | undefined,
  activeProfile: string
): string {
  return JSON.stringify([
    connectionId ?? '__disconnected__',
    requestedProfile == null
      ? ['active', normalizeProfileKey(activeProfile)]
      : ['explicit', normalizeProfileKey(requestedProfile)]
  ])
}

/** React Query keys for schemas must never cross gateways or profiles. */
export function settingsSchemaQueryKey(
  connectionId: string | null,
  requestedProfile: string | undefined,
  activeProfile: string
): readonly [string, string, string] {
  return [
    'hermes-config-schema',
    connectionId ?? '__disconnected__',
    requestedProfile == null ? `__active__${normalizeProfileKey(activeProfile)}` : normalizeProfileKey(requestedProfile)
  ]
}
