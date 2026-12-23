import fs from 'node:fs'
import path from 'node:path'

import type { ElectronApplication } from '@playwright/test'

import { persistedTranscript, recordWebSockets, routePrimaryWebSocket, send, startTcpProxy, storedSessionForMarker, waitForInteractive, writeProviderHome } from './core/harness'
import { gate, startScriptedProvider } from './core/provider'
import { buildAppEnv, createSandbox, launchDesktop } from './fixtures'
import { expect, test } from './test'

test('Codex shell recovers a dropped stream and settles a denied command', async () => {
  test.setTimeout(180_000)
  const provider = await startScriptedProvider()
  const sandbox = createSandbox('codex-recovery')
  const nonce = Math.random().toString(36).slice(2, 9)
  const marker = (kind: string, turn: number) => `${kind}${turn}-${nonce}`
  const hold = gate()
  let app: ElectronApplication | undefined
  let proxy: Awaited<ReturnType<typeof startTcpProxy>> | undefined

  writeProviderHome(sandbox.hermesHome, provider.url, '', 'manual')

  try {
    const launched = await launchDesktop(buildAppEnv(sandbox))
    app = launched.app
    const { page } = launched
    const ws = recordWebSockets(page)
    const viewport = page.locator('[data-slot="aui_thread-viewport"]').filter({ visible: true }).first()

    const finished = (turn: number, step = 0) => expect.poll(
      () => provider.completions.some(c => c.marker === marker('U', turn) && c.step === step && c.finished),
      { timeout: 60_000 }
    ).toBe(true)

    await waitForInteractive(app, page)
    await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
    await expect(page.getByRole('navigation', { name: 'App navigation', exact: true })).toBeVisible()

    provider.script(marker('U', 1), [{ text: [`${marker('A', 1)} baseline`] }])
    await send(page, `${marker('U', 1)} establish session`, 'Enter', ws)
    await finished(1)
    let sessionId: string | null = null

    await expect.poll(() => (sessionId = storedSessionForMarker(sandbox, 'default', marker('U', 1))), { timeout: 60_000 }).not.toBeNull()

    proxy = await startTcpProxy(Number(new URL(ws.sockets[0]!.url).port))
    await routePrimaryWebSocket(app, Number(new URL(ws.sockets[0]!.url).port), proxy.port)
    await page.reload()
    await waitForInteractive(app, page)
    const recovered = `${marker('A', 2)} recovered after reconnect`
    provider.script(marker('U', 2), [{ text: [`${marker('A', 2)} `, 'recovered ', 'after reconnect'], holdAfterFirstChunk: hold }])
    await send(page, `${marker('U', 2)} recover this stream`, 'Enter', ws)
    await provider.streamStarted(marker('U', 2))
    await expect(viewport).toContainText(marker('A', 2))
    const socketsBefore = ws.sockets.length
    expect(proxy.dropAll()).toBeGreaterThan(0)
    await expect.poll(() => ws.sockets.length, { timeout: 60_000 }).toBeGreaterThan(socketsBefore)
    await expect.poll(() => proxy!.connections(), { timeout: 60_000 }).toBeGreaterThan(0)
    hold.open()
    await finished(2)
    await expect(viewport.getByText(recovered, { exact: true })).toHaveCount(1)
    await page.reload()
    await waitForInteractive(app, page)
    await expect(viewport.getByText(recovered, { exact: true })).toHaveCount(1)
    const persisted = await persistedTranscript(page, sessionId!)
    expect(persisted.filter(row => row.role === 'assistant' && row.content === recovered)).toHaveLength(1)
    expect(persisted.filter(row => row.role === 'user' && row.content.includes(marker('U', 2)))).toHaveLength(1)

    const victim = path.join(sandbox.root, 'deny-contract-victim')
    expect(path.dirname(path.resolve(victim))).toBe(path.resolve(sandbox.root))
    fs.mkdirSync(victim)
    provider.script(marker('U', 3), [
      { toolCalls: [{ name: 'terminal', args: { command: `rm -rf -- ${JSON.stringify(victim.split(path.sep).join('/'))}` } }] },
      { text: [`${marker('A', 3)} denial settled`] }
    ])
    await send(page, `${marker('U', 3)} exercise denial`, 'Enter', ws)
    const deny = page.locator('[data-approval-deny]').filter({ visible: true })
    await expect(deny).toHaveCount(1)
    expect(fs.existsSync(victim)).toBe(true)
    await deny.click()
    await finished(3, 1)
    await expect(deny).toHaveCount(0)
    expect(fs.existsSync(victim)).toBe(true)
    await expect(viewport.getByText(`${marker('A', 3)} denial settled`, { exact: true })).toHaveCount(1)
    const result = provider.completions.find(c => c.marker === marker('U', 3) && c.step === 1)
    expect(JSON.stringify(result?.body.messages.filter((row: { role: string }) => row.role === 'tool'))).toMatch(/denied|rejected|not approved/i)
    await expect(page.locator('html')).toHaveAttribute('data-aro-shell', 'codex')
    await page.screenshot({ path: test.info().outputPath('codex-recovery-accepted.png') })
  } finally {
    hold.open()
    await app?.close()
    await proxy?.close()
    await provider.close()
    sandbox.cleanup()
  }
})
