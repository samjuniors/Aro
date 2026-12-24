import '../run-tmp'
import '../fix-electron-tracing'

import { defineConfig } from '@playwright/test'

/**
 * One spec that boots the desktop app and saves pictures of its window, for
 * the manual macOS screenshot workflow (.github/workflows/macos-app-screenshot.yml).
 * Not a release lane: Mac desktop releases stay off.
 */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  timeout: 240_000,
  expect: { timeout: 60_000 },
  retries: 0,
  forbidOnly: true,
  workers: 1,
  reporter: [['list']],
  outputDir: '../../test-results/macos-screenshot',
  use: { trace: 'retain-on-failure' }
})
