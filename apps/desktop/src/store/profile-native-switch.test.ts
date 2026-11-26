// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $preferredLocalTransport } from '@/store/aro-transport'

import { $activeGatewayProfile, $gatewaySwapTarget, ensureGatewayProfile } from './profile'

const withRuntime = (state: string, lastError: null | string = null) => {
  const start = vi.fn().mockResolvedValue({ state, lastError })
  ;(window as any).hermesDesktop = { aroRuntime: { start } }
  $preferredLocalTransport.set('direct-stdio')

  return start
}

afterEach(() => {
  delete (window as any).hermesDesktop
  $preferredLocalTransport.set('hermes-serve')
  $activeGatewayProfile.set('default')
})

describe('ensureGatewayProfile on the native direct-stdio transport', () => {
  it('activates a profile by making its own worker ready', async () => {
    const start = withRuntime('ready')

    await ensureGatewayProfile('work')

    expect(start).toHaveBeenCalledWith('work')
    expect($activeGatewayProfile.get()).toBe('work')
  })

  it('treats an ensure for the already-active profile as a no-op (no swap, no worker call)', async () => {
    const start = withRuntime('ready')

    await ensureGatewayProfile('default')

    expect(start).not.toHaveBeenCalled()
    expect($gatewaySwapTarget.get()).toBeNull()
  })

  it('rejects and keeps the current profile when that worker cannot start', async () => {
    withRuntime('crashed', 'no python')

    await expect(ensureGatewayProfile('work')).rejects.toThrow('no python')
    expect($activeGatewayProfile.get()).toBe('default')
  })
})
