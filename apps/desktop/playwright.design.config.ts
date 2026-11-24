import { defineConfig } from '@playwright/test'

/**
 * Design-mode lane: the renderer alone in Chromium (no Electron, no backend),
 * driven through the seeds in src/lib/design-mode-seed.ts. It exists to catch
 * layout and accessibility regressions on the key screens cheaply.
 *
 *   npx playwright test -c playwright.design.config.ts
 *   npx playwright test -c playwright.design.config.ts --update-snapshots
 */
export default defineConfig({
  testDir: './e2e/design',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  // Baselines are per platform; only Windows ones are committed so far.
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  expect: { toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.02 } },
  use: {
    baseURL: 'http://127.0.0.1:3100',
    // Design mode needs no special port: main.tsx stubs the bridge whenever it is absent.
    viewport: { height: 800, width: 1220 },
    reducedMotion: 'reduce'
  },
  projects: [
    { name: 'light', use: { colorScheme: 'light' } },
    { name: 'dark', use: { colorScheme: 'dark' } }
  ],
  webServer: [
    {
      command: 'node ../../node_modules/vite/bin/vite.js . --host 127.0.0.1 --port 3100',
      // Never adopt whatever already listens here (another project once did and was tested instead).
      reuseExistingServer: false,
      timeout: 120_000,
      url: 'http://127.0.0.1:3100'
    },
    {
      command: 'node e2e/design/fake-gateway.mjs 3101',
      reuseExistingServer: false,
      timeout: 30_000,
      url: 'http://127.0.0.1:3101/__calls'
    }
  ]
})
