import { afterEach, describe, expect, it, vi } from 'vitest'

import { HermesGateway } from '@/api/client'
import { type NativeGatewayRequest, setNativeGatewayRequestResolver } from '@/lib/native-gateway-route'

describe('HermesGateway on a native local boot', () => {
  afterEach(() => setNativeGatewayRequestResolver(null))

  it('sends RPCs of a client that never dials to the native worker', async () => {
    const native = vi.fn(async () => ({ ok: true }))
    const gateway = new HermesGateway()
    setNativeGatewayRequestResolver(client => (client === gateway ? (native as unknown as NativeGatewayRequest) : null))

    await expect(gateway.request('reload.mcp', { confirm: true })).resolves.toEqual({ ok: true })
    expect(native).toHaveBeenCalledWith('reload.mcp', { confirm: true }, undefined)
  })

  it('settles a native call when its signal aborts, like the socket path', async () => {
    const native = vi.fn(() => new Promise(() => undefined))
    const gateway = new HermesGateway()
    const controller = new AbortController()
    setNativeGatewayRequestResolver(() => native as unknown as NativeGatewayRequest)

    const pending = gateway.request('session.list', {}, undefined, controller.signal)
    controller.abort()

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('keeps the not-connected error when no native route applies', async () => {
    const gateway = new HermesGateway()
    setNativeGatewayRequestResolver(() => null)

    await expect(gateway.request('ping')).rejects.toThrow('OLYQA gateway is not connected')
  })
})
