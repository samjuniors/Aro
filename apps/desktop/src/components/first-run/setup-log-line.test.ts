import { describe, expect, it } from 'vitest'

import { isSetupLogLineShown } from './setup-log-line'

describe('isSetupLogLineShown', () => {
  it('hides stage JSON and bootstrap bookkeeping', () => {
    expect(isSetupLogLineShown('{"stages":[{"title":"Download OLYQA"}],"protocol_version":1}')).toBe(false)
    expect(isSetupLogLineShown('{"ok":true,"stage":"prerequisites","skipped":false}')).toBe(false)
    expect(
      isSetupLogLineShown('[bootstrap] starting at 2026-12-22T04:25:10.074Z; activeRoot=C:\\x\\hermes-agent')
    ).toBe(false)
    expect(isSetupLogLineShown('[bootstrap] fetching install.ps1 for fddd352710a7 from GitHub')).toBe(false)
    expect(isSetupLogLineShown('[bootstrap] saved to C:\\x\\bootstrap-cache\\install.ps1')).toBe(false)
    expect(isSetupLogLineShown('   ')).toBe(false)
  })

  it('keeps progress, warnings and anything that only looks like JSON', () => {
    expect(isSetupLogLineShown('-> installing git 2.53.0+3 (win32-x64)')).toBe(true)
    expect(isSetupLogLineShown('[bootstrap] install script exited with code 1')).toBe(true)
    expect(isSetupLogLineShown('{not json}')).toBe(true)
  })
})
