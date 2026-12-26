// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $directRuntimeReady, $preferredLocalTransport } from '@/store/aro-transport'
import { $connection, setConnection } from '@/store/session'

import { $activeGatewayProfile, $gatewaySwapTarget, ensureGatewayProfile } from './profile'

const withRuntime = (
  state: string,
  lastError: null | string = null,
  isProfileRemote?: (profile?: string) => boolean
) => {
  const start = vi.fn().mockResolvedValue({ state, lastError })

  const getConnection = vi.fn().mockResolvedValue({ mode: 'local', url: '', token: '', profile: 'default' })

  ;(window as any).hermesDesktop = {
    aroRuntime: {
      start,
      ...(isProfileRemote ? { isProfileRemote } : {})
    },
    getConnection
  }
  $preferredLocalTransport.set('direct-stdio')

  return { start, getConnection }
}

afterEach(() => {
  delete (window as any).hermesDesktop
  $preferredLocalTransport.set('hermes-serve')
  $activeGatewayProfile.set('default')
  $directRuntimeReady.set(false)
  setConnection(null)
})

describe('ensureGatewayProfile on the native direct-stdio transport', () => {
  it('activates a profile by making its own worker ready', async () => {
    const { start } = withRuntime('ready')

    await ensureGatewayProfile('work')

    expect(start).toHaveBeenCalledWith('work')
    expect($activeGatewayProfile.get()).toBe('work')
  })

  it('publishes the switched-to worker as ready (its status event arrived while another profile was active)', async () => {
    withRuntime('ready')
    $directRuntimeReady.set(false)

    await ensureGatewayProfile('work')

    expect($directRuntimeReady.get()).toBe(true)
  })

  it('treats an ensure for the already-active profile as a no-op (no swap, no worker call)', async () => {
    const { start } = withRuntime('ready')

    await ensureGatewayProfile('default')

    expect(start).not.toHaveBeenCalled()
    expect($gatewaySwapTarget.get()).toBeNull()
  })

  it('rejects and keeps the current profile when that worker cannot start', async () => {
    withRuntime('crashed', 'no python')

    await expect(ensureGatewayProfile('work')).rejects.toThrow('no python')
    expect($activeGatewayProfile.get()).toBe('default')
  })

  it('never starts a local worker for a remote-overridden profile and restores local connection on return', async () => {
    const { start, getConnection } = withRuntime('ready', null, profile => profile === 'work')

    await expect(ensureGatewayProfile('work')).rejects.toThrow()
    expect(start).not.toHaveBeenCalled()
    expect(getConnection).toHaveBeenCalledWith('work')

    setConnection({ mode: 'remote' } as never)
    $activeGatewayProfile.set('work')

    await ensureGatewayProfile('default')
    expect(start).toHaveBeenCalledWith('default')
    expect($activeGatewayProfile.get()).toBe('default')
    expect($connection.get()?.mode).toBe('local')
  })
})
