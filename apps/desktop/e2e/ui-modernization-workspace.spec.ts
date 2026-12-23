import { createServer } from 'node:http'

import { setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

test('uses native workspace tabs, project labels, command focus and browser navigation', async () => {
  test.setTimeout(240_000)
  const requests: string[] = []

  const server = createServer((request, response) => {
    const route = request.url ?? '/'
    requests.push(route)
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(`<!doctype html><title>OLYQA browser fixture</title><h1>Local page ${route === '/second' ? 'two' : 'one'}</h1>`)
  })

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()

  if (!address || typeof address === 'string') {throw new Error('The local browser fixture did not open a TCP port')}
  const url = `http://127.0.0.1:${address.port}`
  let fixture: Awaited<ReturnType<typeof setupMockBackend>> | undefined

  try {
    fixture = await setupMockBackend()
    await waitForAppReady(fixture, 120_000)
    const { page } = fixture
    // The first-session tour and the "New" tip would take the clicks and the first Escape.
    await page.evaluate(() => localStorage.setItem('aro.desktop.firstSessionTourSeen.v1', 'true'))
    await page.getByRole('button', { name: 'Got it', exact: true }).click()
    const composer = page.locator('[contenteditable="true"]').first()
    await composer.press('Control+K')
    const palette = page.getByRole('dialog', { name: 'Command palette', exact: true })
    await expect(palette.getByRole('combobox')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(palette).toBeHidden()
    await expect(composer).toBeFocused()
    await page.getByRole('button', { name: /^Clone a Git repository/ }).click()
    const project = page.getByRole('dialog', { name: 'Create project', exact: true })
    await expect(project.getByRole('textbox', { name: 'Project name', exact: true })).toBeFocused()
    await page.screenshot({ path: test.info().outputPath('project-dialog.png') })
    await page.keyboard.press('Escape')
    await expect(project).toBeHidden()
    await expect(composer).toBeFocused()

    await page.getByRole('button', { name: /Toggle side panel/ }).click()
    const tools = page.getByRole('group', { name: 'Workspace tools', exact: true })
    // A new task has no tabs yet: the panel opens on its launch list.
    await page.locator('[data-launch-action="terminal"]').click()
    const terminals = page.getByRole('tablist', { name: 'Terminals', exact: true })
    await page.getByRole('button', { name: 'New terminal', exact: true }).click()
    const tabs = terminals.getByRole('tab')
    await expect(tabs).toHaveCount(2)
    // Selecting a terminal hands focus to its shell, so check the selection.
    await tabs.first().press('End')
    await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
    await tabs.last().press('Home')
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
    await page.screenshot({ path: test.info().outputPath('terminal-tabs.png') })

    const add = tools.getByRole('button', { name: 'New tab · Open Launchpad', exact: true })
    await add.click()
    await page.getByRole('menuitem', { name: 'Browser', exact: true }).click()
    await page.getByRole('button', { name: 'Not now', exact: true }).click()
    // Behind the Browser page the panel is hidden, so its tabs leave the title bar.
    await expect(page.locator('.app-titlebar [data-aro-add-tab]')).toHaveCount(0)
    const toolbar = page.getByRole('toolbar').filter({ has: page.locator('input') }).last()
    const browserAddress = toolbar.getByRole('textbox').first()
    await browserAddress.fill(`${url}/`)
    await browserAddress.press('Enter')
    await expect.poll(() => requests.includes('/')).toBe(true)
    await browserAddress.fill(`${url}/second`)
    await browserAddress.press('Enter')
    await expect.poll(() => requests.includes('/second')).toBe(true)
    await page.screenshot({ path: test.info().outputPath('browser-navigation.png') })
  } finally {
    await fixture?.cleanup()
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})
