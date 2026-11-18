import { afterEach, describe, expect, it } from 'vitest'

import { $desktopBoot, completeDesktopBoot, enterOfflineWorkspaceMode, failDesktopBoot } from '@/store/boot'
import { setGatewayState } from '@/store/session'

import { $aroRuntimeStatus, AroRuntimeUnavailableError, createHermesServeRuntimeAdapter } from './runtime'

afterEach(() => {
  completeDesktopBoot()
  setGatewayState('closed')
})

describe('Aro renderer runtime adapter', () => {
  it('exposes hermes-serve compatibility capabilities and offline workspace mode', () => {
    const adapter = createHermesServeRuntimeAdapter()

    expect(adapter.id).toBe('aro-hermes-serve')
    expect(adapter.capabilities.protocol).toBe('hermes-serve-jsonrpc-v1')
    expect(adapter.capabilities.tools).toBe(true)
    expect(adapter.capabilities.sessions).toBe(true)
    expect(adapter.capabilities.approvals).toBe(true)
    expect(adapter.capabilities.streaming).toBe(true)
    expect(adapter.capabilities.persistence).toBe(true)
    expect(adapter.capabilities.offlineWorkspace).toBe(true)
    expect(adapter.capabilities.remoteGatewaysOptional).toBe(true)
    expect(adapter.capabilities.messagingGatewaysOptional).toBe(true)
  })

  it('transitions cleanly between error, offline, and connected states', async () => {
    const adapter = createHermesServeRuntimeAdapter()

    setGatewayState('closed')
    failDesktopBoot('Backend failed to start')
    expect($aroRuntimeStatus.get().state).toBe('error')
    expect(adapter.isAvailable()).toBe(false)

    await expect(adapter.request('ping')).rejects.toBeInstanceOf(AroRuntimeUnavailableError)

    enterOfflineWorkspaceMode()
    expect($aroRuntimeStatus.get().state).toBe('offline')
    expect($aroRuntimeStatus.get().offlineMode).toBe(true)

    adapter.openRecovery()
    expect($desktopBoot.get().offlineMode).toBe(false)
    expect($aroRuntimeStatus.get().state).toBe('error')

    setGatewayState('open')
    completeDesktopBoot()
    expect($aroRuntimeStatus.get().state).toBe('connected')
  })
})
