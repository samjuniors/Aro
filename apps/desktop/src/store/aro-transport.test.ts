// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setConnection } from '@/store/session'

import { $preferredLocalTransport, isAroDirectStdioActive, requestAroDirect } from './aro-transport'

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
})

// Last: the refusal is remembered for the rest of the module's life while no connection is known.
describe('requestAroDirect', () => {
  it('passes results and other errors through', async () => {
    const request = vi.fn().mockResolvedValueOnce({ ok: 1 }).mockRejectedValueOnce(new Error('worker crashed'))
    ;(window as any).hermesDesktop = { aroRuntime: { request } }

    await expect(requestAroDirect({ method: 'm', params: {}, profile: 'default' })).resolves.toEqual({
      result: { ok: 1 }
    })
    await expect(requestAroDirect({ method: 'm', params: {}, profile: 'default' })).rejects.toThrow('worker crashed')
  })

  it("falls through on main's remote refusal and stops routing locally until a connection is known", async () => {
    const request = vi
      .fn()
      .mockRejectedValue(new Error('A remote backend is active; the local Aro worker is not started.'))
    ;(window as any).hermesDesktop = { aroRuntime: { request } }
    $preferredLocalTransport.set('direct-stdio')

    await expect(requestAroDirect({ method: 'm', params: {}, profile: 'default' })).resolves.toBeUndefined()
    expect(isAroDirectStdioActive('local')).toBe(false)
    setConnection({ mode: 'local' } as never)
    expect(isAroDirectStdioActive('local')).toBe(true)
  })
})
