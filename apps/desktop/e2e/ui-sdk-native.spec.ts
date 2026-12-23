import { spawn, type ChildProcess } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'

import { _electron, expect, test } from '@playwright/test'

import { buildAppEnv, createSandbox, findElectron } from './fixtures'

const desktop = path.resolve(import.meta.dirname, '..')
let server: ChildProcess | undefined
const url = 'http://127.0.0.1:5187/e2e/ui-sdk-fixture.html'

test.beforeAll(async () => {
  server = spawn(process.execPath, [path.resolve(desktop, '../../node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5187', '--strictPort'], { cwd: desktop, windowsHide: true, stdio: 'pipe' })
  let log = ''
  server.stdout?.on('data', data => { log += String(data) })
  server.stderr?.on('data', data => { log += String(data) })
  await expect.poll(async () => {
    if (server?.exitCode !== null) { throw new Error(log) }
    return fetch(url).then(response => response.ok).catch(() => false)
  }, { timeout: 60_000 }).toBe(true)
})

test.afterAll(() => { server?.kill() })

for (const scale of [1, 1.25, 1.5]) {
  test(`native UI SDK keyboard, focus and nested popups at ${scale * 100}%`, async () => {
    test.setTimeout(180_000)
    const sandbox = createSandbox('ui-sdk-native')
    const host = path.join(sandbox.root, 'host.cjs')
    fs.writeFileSync(host, `const {app,BrowserWindow}=require('electron');
app.setPath('userData', process.env.HERMES_DESKTOP_USER_DATA_DIR);
app.whenReady().then(()=>{const win=new BrowserWindow({width:1220,height:800,webPreferences:{contextIsolation:true,sandbox:true}});win.loadURL(${JSON.stringify(url)});});
app.on('window-all-closed',()=>app.quit());`)
    const app = await _electron.launch({ executablePath: findElectron(), args: [host, '--disable-gpu', `--force-device-scale-factor=${scale}`], cwd: desktop, env: buildAppEnv(sandbox), timeout: 60_000 })
    const page = await app.firstWindow({ timeout: 30_000 })
    try {
      await expect(page.getByRole('heading', { name: 'OLYQA primitive interaction fixture' })).toBeVisible({ timeout: 60_000 })
      expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(scale, 1)
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: `${mode === 'light' ? 'Light' : 'Dark'} theme` }).click()
        const toggle = page.getByRole('switch', { name: 'Preference', exact: true })
        const previous = await toggle.getAttribute('aria-checked')
        await toggle.focus()
        await page.keyboard.press('Space')
        await expect(toggle).toHaveAttribute('aria-checked', previous === 'true' ? 'false' : 'true')
        const locked = page.getByRole('switch', { name: 'Locked preference' })
        await expect(locked).toBeDisabled()
        const checkbox = page.getByRole('checkbox', { name: 'Include changes' })
        const oldChecked = await checkbox.getAttribute('aria-checked')
        await checkbox.focus()
        await page.keyboard.press('Space')
        await expect(checkbox).toHaveAttribute('aria-checked', oldChecked === 'true' ? 'false' : 'true')

        const hint = page.getByRole('button', { name: 'Hint', exact: true })
        await hint.focus()
        await expect(page.getByRole('tooltip', { name: 'Keyboard hint' })).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.getByRole('tooltip')).toBeHidden()
        await expect(hint).toBeFocused()

        const actions = page.getByRole('button', { name: 'Actions', exact: true })
        await actions.press('ArrowDown')
        await expect(page.getByRole('menu')).toBeVisible()
        await page.keyboard.press('End')
        await page.keyboard.press('Enter')
        await expect(page.getByText('Last action: Archive', { exact: true })).toBeVisible()
        await expect(actions).toBeFocused()

        const open = page.getByRole('button', { name: 'Open preferences' })
        await open.click()
        const dialog = page.getByRole('dialog', { name: 'Preferences', exact: true })
        await expect(dialog).toBeVisible()
        for (let i = 0; i < 7; i++) {
          await page.keyboard.press('Tab')
          expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true)
        }
        const choice = dialog.getByRole('combobox', { name: 'Dialog choice', exact: true })
        await choice.press('ArrowDown')
        await expect(page.getByRole('listbox')).toBeVisible()
        await page.keyboard.press('End')
        await page.keyboard.press('Enter')
        await expect(choice).toContainText('Last')
        await expect(dialog).toBeVisible()
        const sharedChoice = dialog.getByRole('combobox', { name: 'Shared dialog choice' })
        await sharedChoice.press('ArrowDown')
        const sharedLast = dialog.getByRole('option', { name: 'Shared last' })
        await expect(sharedLast).toBeVisible()
        await expect(dialog.getByRole('option', { name: 'Shared first' })).toBeFocused()
        await page.keyboard.press('End')
        await expect(sharedLast).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(sharedChoice).toContainText('Shared last')
        await expect(sharedChoice).toBeFocused()
        await expect(dialog).toBeVisible()
        await page.screenshot({ path: test.info().outputPath(`nested-select-${mode}-${scale}.png`) })
        await page.keyboard.press('Escape')
        await expect(dialog).toBeHidden()
        await expect(open).toBeFocused()

        await page.getByRole('button', { name: 'Remove item', exact: true }).click()
        const alert = page.getByRole('alertdialog', { name: 'Remove item?' })
        await expect(alert).toBeVisible()
        await alert.getByRole('button', { name: 'Keep item' }).click()
        await expect(alert).toBeHidden()
        await expect(page.getByText('Confirmed: 0', { exact: true })).toBeVisible()
        await page.screenshot({ path: test.info().outputPath(`controls-${mode}-${scale}.png`) })
      }
    } finally {
      await app.close().catch(() => undefined)
      sandbox.cleanup()
    }
  })
}
