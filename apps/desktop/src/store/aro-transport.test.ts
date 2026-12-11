// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { setConnection } from '@/store/session'

import { $preferredLocalTransport, connectionIsLocal, isAroDirectStdioActive } from './aro-transport'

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

// Last: these leave the module's last-known connection mode set.
describe('connectionIsLocal', () => {
  it("trusts a known descriptor, else the last known mode, else main's boot answer", () => {
    ;(window as any).hermesDesktop = { aroRuntime: { remoteActiveAtBoot: true } }
    expect(connectionIsLocal(null)).toBe(false)
    expect(connectionIsLocal({ mode: 'local' })).toBe(true)
    // A later null descriptor (a failed re-mint) keeps the last known mode.
    expect(connectionIsLocal(null)).toBe(true)
    expect(connectionIsLocal({ mode: 'remote' })).toBe(false)
    expect(connectionIsLocal(null)).toBe(false)
  })
})
