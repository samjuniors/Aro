import * as fs from 'node:fs'
import * as path from 'node:path'

import { setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

// Opt-in native computer-use handoff. It does not run during ordinary E2E.
test('hold an isolated desktop for the native visual acceptance pass', async () => {
  test.skip(!process.env.ARO_UI_MANUAL_DIR, 'Set ARO_UI_MANUAL_DIR for a bounded native acceptance session')
  test.setTimeout(660_000)
  const folder = process.env.ARO_UI_MANUAL_DIR!
  fs.mkdirSync(folder, { recursive: true })
  const fixture = await setupMockBackend()
  try {
    await waitForAppReady(fixture, 120_000)
    await fixture.page.setViewportSize({ width: 1280, height: 880 })
    fs.writeFileSync(path.join(folder, 'ready.json'), JSON.stringify({ url: fixture.page.url(), pid: fixture.app.process().pid, isolated: true }))
    await expect.poll(() => fs.existsSync(path.join(folder, 'release')), { timeout: 540_000, intervals: [500] }).toBe(true)
    await fixture.page.screenshot({ path: path.join(folder, 'native-final-state.png'), animations: 'disabled' })
  } finally {
    await fixture.cleanup()
  }
})
