import { describe, expect, it } from 'vitest'

import { settingsDraftIdentity, settingsSchemaQueryKey } from './settings-query-identity'

describe('Settings gateway/profile isolation', () => {
  it('remounts the active draft when a gateway changes but leaves its other cache untouched', () => {
    expect(settingsDraftIdentity('gateway-A', undefined, 'default')).not.toBe(
      settingsDraftIdentity('gateway-B', undefined, 'default')
    )
    expect(settingsSchemaQueryKey('gateway-A', undefined, 'default')).not.toEqual(
      settingsSchemaQueryKey('gateway-B', undefined, 'default')
    )
  })

  it('remounts the active draft when the gateway switches active profile', () => {
    expect(settingsDraftIdentity('gateway-A', undefined, 'default')).not.toBe(
      settingsDraftIdentity('gateway-A', undefined, 'worker')
    )
    expect(settingsSchemaQueryKey('gateway-A', undefined, 'default')).not.toEqual(
      settingsSchemaQueryKey('gateway-A', undefined, 'worker')
    )
  })

  it('does not reset an explicitly pinned profile when the active one changes', () => {
    expect(settingsDraftIdentity('gateway-A', 'worker', 'default')).toBe(
      settingsDraftIdentity('gateway-A', 'worker', 'manager')
    )
    expect(settingsSchemaQueryKey('gateway-A', 'worker', 'default')).toEqual(
      settingsSchemaQueryKey('gateway-A', 'worker', 'manager')
    )
  })

  it('distinguishes explicit profile from ambient active profile even when the names match', () => {
    expect(settingsDraftIdentity('gateway-A', 'default', 'default')).not.toBe(
      settingsDraftIdentity('gateway-A', undefined, 'default')
    )
  })
})
