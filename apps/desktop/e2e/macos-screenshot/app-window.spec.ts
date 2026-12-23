/**
 * Boots the desktop app against a scripted local model, waits until the chat
 * window is interactive, and saves two pictures into SCREENSHOT_DIR:
 *
 *  - app-playwright.png: the renderer, from Playwright's page.screenshot().
 *  - app-window.png: the native window only, from `screencapture -l` with the
 *    window's CGWindowID (macOS only; best effort, the renderer picture is the
 *    one the test requires).
 */

import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'

import { expect, test } from '@playwright/test'

import {
  coreAppEnv,
  createCoreSandbox,
  launchCoreApp,
  REPO_ROOT,
  waitForInteractive,
  writeProviderHome
} from '../core/harness'
import { startScriptedProvider } from '../core/provider'

const SCREENSHOT_DIR = path.resolve(process.env.SCREENSHOT_DIR || path.join(REPO_ROOT, 'screenshots'))

test('desktop app window renders and is captured', async () => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })
  const provider = await startScriptedProvider()
  const sandbox = createCoreSandbox('screenshot')
  writeProviderHome(sandbox.hermesHome, provider.url)
  const { app, page } = await launchCoreApp(coreAppEnv(sandbox))

  try {
    await waitForInteractive(app, page)
    // Let fonts and the first paint settle before the picture.
    await page.waitForTimeout(2_000)

    const rendererShot = path.join(SCREENSHOT_DIR, 'app-playwright.png')
    await page.screenshot({ path: rendererShot })
    expect(fs.statSync(rendererShot).size).toBeGreaterThan(10_000)

    if (process.platform === 'darwin') {
      // getMediaSourceId() is "window:<CGWindowID>:0" on macOS.
      const sourceId = await app.evaluate(({ app: electronApp, BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0]
        win.show()
        win.focus()
        electronApp.focus({ steal: true })

        return win.getMediaSourceId()
      })
      const windowId = sourceId.split(':')[1]

      try {
        execFileSync('screencapture', ['-x', '-o', '-l', windowId, path.join(SCREENSHOT_DIR, 'app-window.png')])
      } catch (error) {
        console.warn(`screencapture of window ${windowId} failed: ${String(error)}`)
      }
    }
  } finally {
    await app.close().catch(() => undefined)
    await provider.close()
    sandbox.cleanup()
  }
})
