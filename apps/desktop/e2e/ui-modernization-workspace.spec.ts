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
  if (!address || typeof address === 'string') throw new Error('The local browser fixture did not open a TCP port')
  const url = `http://127.0.0.1:${address.port}`
  let fixture: Awaited<ReturnType<typeof setupMockBackend>> | undefined

  try {
    fixture = await setupMockBackend()
    await waitForAppReady(fixture, 120_000)
    const { page } = fixture
    const search = page.getByRole('button', { name: 'Search commands', exact: true })
    await search.press('Enter')
    const palette = page.getByRole('dialog', { name: 'Command palette', exact: true })
    await expect(palette.getByRole('combobox')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(palette).toBeHidden()
    await expect(search).toBeFocused()
    const newProject = page.getByRole('button', { name: 'New project', exact: true })
    await newProject.click()
    const project = page.getByRole('dialog', { name: 'Create project', exact: true })
    await expect(project.getByRole('textbox', { name: 'Project name', exact: true })).toBeFocused()
    await page.screenshot({ path: test.info().outputPath('project-dialog.png') })
    await page.keyboard.press('Escape')
    await expect(project).toBeHidden()
    await expect(newProject).toBeFocused()

    await page.getByRole('button', { name: /Toggle workspace panel/ }).click()
    const tools = page.getByRole('group', { name: 'Workspace tools', exact: true })
    await tools.getByRole('button', { name: 'Terminal', exact: true }).click()
    const terminals = page.getByRole('tablist', { name: 'Terminals', exact: true })
    await page.getByRole('button', { name: 'New terminal', exact: true }).click()
    const tabs = terminals.getByRole('tab')
    await expect(tabs).toHaveCount(2)
    await tabs.first().press('End')
    await expect(tabs.last()).toBeFocused()
    await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
    await tabs.last().press('Home')
    await expect(tabs.first()).toBeFocused()
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
    await page.screenshot({ path: test.info().outputPath('terminal-tabs.png') })

    const add = tools.getByRole('button', { name: 'New tab · Open Launchpad', exact: true })
    await add.click()
    const launchpad = page.getByRole('textbox', { name: 'Search workspace tools', exact: true })
    await launchpad.fill(`${url}/`)
    await launchpad.press('Enter')
    await expect.poll(() => requests.includes('/')).toBe(true)
    const toolbar = page.getByRole('toolbar').filter({ has: page.locator('input') }).last()
    const browserAddress = toolbar.getByRole('textbox').first()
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
