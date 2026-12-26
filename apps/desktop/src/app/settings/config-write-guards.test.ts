import { describe, expect, it } from 'vitest'

import { expectedConfigFields, mergeSavedConfigPatch } from './config-write-guards'

describe('OLYQA Settings conditional config writes', () => {
  it('asserts only edited leaves and never sends the unrelated snapshot', () => {
    const oldConfig = {
      approvals: { mode: 'manual', timeout: 60 },
      checkpoints: { enabled: false },
      providers: { private: { api_key: 'not-in-a-dirty-field' } }
    }

    const patch = { approvals: { mode: 'smart' }, checkpoints: { enabled: true } }

    expect(expectedConfigFields(oldConfig, patch)).toEqual([
      { path: ['approvals', 'mode'], present: true, value: 'manual' },
      { path: ['checkpoints', 'enabled'], present: true, value: false }
    ])
    expect(JSON.stringify(expectedConfigFields(oldConfig, patch))).not.toContain('not-in-a-dirty-field')
  })

  it('distinguishes absent values from null and handles extension keys with dots', () => {
    const expectations = expectedConfigFields(
      { integration: { 'one.two': null } },
      { integration: { 'one.two': 'new', 'other.test': true } }
    )

    expect(expectations).toEqual([
      { path: ['integration', 'one.two'], present: true, value: null },
      { path: ['integration', 'other.test'], present: false }
    ])
  })

  it('compares a whole non-object branch when replacing its shape', () => {
    expect(expectedConfigFields({ model: 'old' }, { model: { default: 'new' } })).toEqual([
      { path: ['model'], present: true, value: 'old' }
    ])
  })

  it('preserves newer unrelated cache siblings after a partial save', () => {
    const cached = { approvals: { mode: 'manual', timeout: 90 }, model: 'newer-cli-model' }
    const savedPatch = { approvals: { mode: 'smart' } }
    const merged = mergeSavedConfigPatch(cached, savedPatch)

    expect(merged).toEqual({ approvals: { mode: 'smart', timeout: 90 }, model: 'newer-cli-model' })
    expect(cached.approvals.mode).toBe('manual')
    expect(savedPatch.approvals.mode).toBe('smart')
  })

  it('refuses unsafe prototype keys in a cached patch', () => {
    const malicious = JSON.parse('{"__proto__":{"polluted":true}}')
    expect(() => mergeSavedConfigPatch({}, malicious)).toThrow(/Unsafe configuration patch/)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})
