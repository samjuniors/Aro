// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setConnection } from '@/store/session'

import { $preferredLocalTransport, isAroDirectStdioActive, isLocalProfileNative } from './aro-transport'

const withBridge = () => {
  ;(window as any).hermesDesktop = { aroRuntime: {} }
}

afterEach(() => {
  delete (window as any).hermesDesktop
  $preferredLocalTransport.set('hermes-serve')
  setConnection(null)
})

describe('isAroDirectStdioActive', () => {
  it('routes local requests natively only when the bridge exists and direct-stdio is chosen', () => {
    $preferredLocalTransport.set('direct-stdio')
    expect(isAroDirectStdioActive('local')).toBe(false)
    withBridge()
    expect(isAroDirectStdioActive('local')).toBe(true)
    expect(isAroDirectStdioActive()).toBe(true)
    $preferredLocalTransport.set('hermes-serve')
    expect(isAroDirectStdioActive('local')).toBe(false)
  })

  it('never captures a remote connection or another backend id', () => {
    withBridge()
    $preferredLocalTransport.set('direct-stdio')
    expect(isAroDirectStdioActive('remote-1')).toBe(false)
    setConnection({ mode: 'remote' } as never)
    expect(isAroDirectStdioActive('local')).toBe(false)
  })

  it('skips only profiles with a remote override while keeping local profiles on stdio', () => {
    ;(window as any).hermesDesktop = {
      aroRuntime: {
        isProfileRemote: (profile?: string) => profile === 'work'
      }
    }
    setConnection({ mode: 'local' } as never)
    $preferredLocalTransport.set('direct-stdio')
    expect(isAroDirectStdioActive('local', 'default')).toBe(true)
    expect(isAroDirectStdioActive('local', 'work')).toBe(false)
    expect(isAroDirectStdioActive(null, 'work')).toBe(false)
  })
})

describe('isLocalProfileNative', () => {
  it("follows the target profile's own route, not a remote foreground descriptor", () => {
    ;(window as any).hermesDesktop = {
      aroRuntime: {
        isProfileRemote: (profile?: string) => profile === 'default'
      }
    }
    setConnection({ mode: 'remote' } as never)
    $preferredLocalTransport.set('direct-stdio')
    expect(isAroDirectStdioActive('local', 'work')).toBe(false)
    expect(isLocalProfileNative('local', 'work')).toBe(true)
    expect(isLocalProfileNative(null, 'default')).toBe(false)
    expect(isLocalProfileNative('remote-1', 'work')).toBe(false)
    $preferredLocalTransport.set('hermes-serve')
    expect(isLocalProfileNative('local', 'work')).toBe(false)
  })
})

describe('connectionIsLocal', () => {
  // A fresh module: the last-known mode is module state.
  const fresh = async () => {
    vi.resetModules()

    return (await import('./aro-transport')).connectionIsLocal
  }

  it("falls back to main's boot answer while no connection was ever known", async () => {
    ;(window as any).hermesDesktop = { aroRuntime: { remoteActiveAtBoot: true } }
    expect((await fresh())(null)).toBe(false)
    ;(window as any).hermesDesktop = { aroRuntime: { remoteActiveAtBoot: false } }
    expect((await fresh())(null)).toBe(true)
  })

  it('keeps the last known mode across a later null descriptor', async () => {
    ;(window as any).hermesDesktop = { aroRuntime: { remoteActiveAtBoot: true } }
    const connectionIsLocal = await fresh()

    expect(connectionIsLocal({ mode: 'local' })).toBe(true)
    expect(connectionIsLocal(null)).toBe(true)
    expect(connectionIsLocal({ mode: 'remote' })).toBe(false)
    expect(connectionIsLocal(null)).toBe(false)
  })
})
