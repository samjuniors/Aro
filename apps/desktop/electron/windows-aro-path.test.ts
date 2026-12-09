import { describe, expect, it } from 'vitest'

import { buildPathExtCandidates, resolveVenvAroCommand } from './windows-aro-path'

describe('windows-aro-path', () => {
  it('exports valid resolution functions', () => {
    expect(typeof buildPathExtCandidates).toBe('function')
    expect(typeof resolveVenvAroCommand).toBe('function')
  })
})

