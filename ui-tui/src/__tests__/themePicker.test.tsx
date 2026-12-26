import { PassThrough } from 'stream'

import { renderSync } from '@hermes/ink'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { applySkin } from '../app/createGatewayEventHandler.js'
import { getUiState, resetUiState } from '../app/uiStore.js'
import { ThemePicker } from '../components/themePicker.js'
import type { GatewayClient } from '../gatewayClient.js'
import type { GatewaySkin } from '../gatewayTypes.js'

const skin = (name: string, accent: string) =>
  ({ colors: { banner_text: '#E4E4E7', ui_accent: accent }, name }) as unknown as GatewaySkin

const ONE = skin('one', '#4ADE80')
const TWO = skin('two', '#7AA2F7')
const DOWN = '\u001b[B'

const open = async () => {
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    ref: () => {},
    setRawMode: () => {},
    unref: () => {}
  })

  const stdout = Object.assign(new PassThrough(), { columns: 100, isTTY: false, rows: 30 })
  const onClose = vi.fn()

  const request = vi.fn(async (method: string) =>
    method === 'config.get' ? { skins: [ONE, TWO], value: 'one' } : { value: 'two' }
  )

  const app = renderSync(
    <ThemePicker gw={{ request } as unknown as GatewayClient} onClose={onClose} t={getUiState().theme} />,
    {
      patchConsole: false,
      stdin: stdin as unknown as NodeJS.ReadStream,
      stdout: stdout as unknown as NodeJS.WriteStream
    }
  )

  await vi.waitFor(() => expect(request).toHaveBeenCalled())
  await new Promise(resolve => setTimeout(resolve, 50))

  return { app, onClose, request, stdin }
}

const accent = () => getUiState().theme.color.accent.toUpperCase()

describe('ThemePicker', () => {
  beforeEach(() => applySkin(ONE))
  afterEach(() => resetUiState())

  it('previews while moving and puts the old theme back when closed without saving', async () => {
    const { app, request, stdin } = await open()

    stdin.write(DOWN)
    await vi.waitFor(() => expect(accent()).toBe('#7AA2F7'))

    app.unmount()
    app.cleanup()
    expect(accent()).toBe('#4ADE80')
    expect(request).not.toHaveBeenCalledWith('config.set', expect.anything())
  })

  it('saves on Enter and keeps the picked theme', async () => {
    const { app, onClose, request, stdin } = await open()

    stdin.write(DOWN)
    await vi.waitFor(() => expect(accent()).toBe('#7AA2F7'))
    stdin.write('\r')
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(request).toHaveBeenCalledWith('config.set', { key: 'skin', value: 'two' })

    app.unmount()
    app.cleanup()
    expect(accent()).toBe('#7AA2F7')
  })
})
