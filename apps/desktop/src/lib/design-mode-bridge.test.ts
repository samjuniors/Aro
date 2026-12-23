import { describe, expect, it } from 'vitest'

import { withInertBridge } from './design-mode-bridge'

describe('withInertBridge', () => {
  it('keeps stubbed members and gives every unknown member a safe default', async () => {
    const bridge = withInertBridge({ platform: 'win32' }) as Record<string, any>

    expect(bridge.platform).toBe('win32')
    expect(bridge.api.onControl(() => {})).toBeTypeOf('function')
    expect(bridge.onBackendExit()).toBeTypeOf('function')
    await expect(bridge.connections.list()).resolves.toBeNull()
    await expect(Promise.resolve(bridge.api)).resolves.toBe(bridge.api)
  })
})
