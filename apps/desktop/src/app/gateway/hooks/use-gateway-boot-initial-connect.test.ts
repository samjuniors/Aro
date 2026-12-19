import { GatewayReauthRequiredError } from '@hermes/shared'
import { describe, expect, it, vi } from 'vitest'

import { awaitBackendOutsideSetup, connectInitialGateway } from './use-gateway-boot'

const never = () => false

describe('connectInitialGateway (initial-boot dial retry, #49645)', () => {
  it('retries past transient transport failures and resolves once a connect succeeds', async () => {
    const connect = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('WebSocket connection closed (1006)'))
      .mockRejectedValueOnce(new Error('connect ECONNREFUSED'))
      .mockResolvedValueOnce(undefined)

    await expect(connectInitialGateway({ connect, delayMs: 0, isCancelled: never })).resolves.toBeUndefined()
    expect(connect).toHaveBeenCalledTimes(3)
  })

  it('throws the last error after exhausting all attempts', async () => {
    const connect = vi.fn<() => Promise<void>>().mockRejectedValue(new Error('backend cold'))

    await expect(connectInitialGateway({ attempts: 3, connect, delayMs: 0, isCancelled: never })).rejects.toThrow(
      'backend cold'
    )
    expect(connect).toHaveBeenCalledTimes(3)
  })

  it('fails fast on reauth errors without retrying', async () => {
    const connect = vi.fn<() => Promise<void>>().mockRejectedValue(new GatewayReauthRequiredError('sign in again'))

    await expect(connectInitialGateway({ connect, delayMs: 0, isCancelled: never })).rejects.toBeInstanceOf(
      GatewayReauthRequiredError
    )
    expect(connect).toHaveBeenCalledTimes(1)
  })

  it('stops retrying once cancelled (component unmounted)', async () => {
    let cancelled = false

    const connect = vi.fn<() => Promise<void>>().mockImplementation(() => {
      cancelled = true

      return Promise.reject(new Error('connect ECONNREFUSED'))
    })

    await expect(connectInitialGateway({ connect, delayMs: 0, isCancelled: () => cancelled })).rejects.toThrow(
      'connect ECONNREFUSED'
    )
    expect(connect).toHaveBeenCalledTimes(1)
  })
})

describe('awaitBackendOutsideSetup (first-run setup must not time out the boot)', () => {
  const opts = (busy: boolean[]) => ({
    budgetMs: 5,
    message: 'Timed out connecting to OLYQA backend',
    setupBusy: vi.fn(async () => busy.shift() ?? false)
  })

  it('keeps waiting while setup is showing or installing, then resolves', async () => {
    const connection = new Promise<string>(resolve => setTimeout(() => resolve('conn'), 40))

    const o = { ...opts([]), setupBusy: vi.fn(async () => true) }

    await expect(awaitBackendOutsideSetup(connection, o)).resolves.toBe('conn')
    expect(o.setupBusy).toHaveBeenCalled()
  })

  it('times out when setup is idle and the backend never answers', async () => {
    const o = opts([])

    await expect(awaitBackendOutsideSetup(new Promise<string>(() => {}), o)).rejects.toThrow('Timed out connecting')
    expect(o.setupBusy).toHaveBeenCalledTimes(1)
  })

  it('gives one full budget after setup ends before timing out', async () => {
    const o = opts([true, false])

    await expect(awaitBackendOutsideSetup(new Promise<string>(() => {}), o)).rejects.toThrow('Timed out connecting')
    expect(o.setupBusy).toHaveBeenCalledTimes(3)
  })
})
