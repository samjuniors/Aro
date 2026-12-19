import * as fs from 'node:fs'
import * as path from 'node:path'

import { CONFIG_SUBPAGES } from '../src/app/settings/config-subpages'
import { APPEARANCE_SUBPAGES } from '../src/app/settings/appearance-subpages'
import { OTHER_SUBPAGES } from '../src/app/settings/other-subpages'

import { setupMockBackend, waitForAppReady } from './fixtures'
import { allowErrorBanners, expect, test } from './test'

interface AuditSurface {
  id: string
  route: string
  source: string
}

const pageSurfaces: AuditSurface[] = [
  ['workspace', '/', 'app/chat/index.tsx'],
  ['sessions', '/command-center', 'app/command-center/index.tsx'],
  ['capabilities', '/capabilities', 'app/capabilities/index.tsx'],
  ['capabilities-toolsets', '/capabilities?tab=toolsets', 'app/capabilities/toolsets/toolsets-tab.tsx'],
  ['capabilities-connectors', '/capabilities?tab=connectors', 'app/capabilities/connectors/connectors-tab.tsx'],
  ['capabilities-plugins', '/capabilities?tab=plugins', 'app/capabilities/plugins/plugins-tab.tsx'],
  ['messaging', '/messaging', 'app/messaging/index.tsx'],
  ['webhooks', '/webhooks', 'app/webhooks/index.tsx'],
  ['artifacts', '/artifacts', 'app/artifacts/index.tsx'],
  ['scheduled-tasks', '/cron', 'app/cron/index.tsx'],
  ['profiles', '/profiles', 'app/profiles/index.tsx'],
  ['agents', '/agents', 'app/agents/index.tsx'],
  ['memory-map', '/starmap', 'app/starmap/index.tsx'],
  ['session-import', '/session-import', 'app/session-import/index.tsx'],
  ['transcript', '/aro-transcript', 'aro/ToolTimeline.tsx'],
  ['review', '/aro-review', 'aro/ReviewHunks.tsx'],
  ['tasks', '/aro-tasks', 'aro/TasksBoard.tsx'],
  ['bridge', '/aro-agent', 'aro/AroBridgeView.tsx'],
  ['rules', '/aro-rules', 'aro/RulesView.tsx'],
  ['agent-catalog', '/aro-agents', 'aro/AgentsView.tsx'],
  ['doctor', '/aro-doctor', 'aro/OnboardingDoctorView.tsx'],
  ['kanban', '/kanban', 'plugins/kanban/plugin.tsx'],
].map(([id, route, source]) => ({ id, route, source }))

const settingsSurfaces: AuditSurface[] = [
  { id: 'settings-overview', route: '/settings', source: 'app/settings/settings-overview.tsx' },
  ...APPEARANCE_SUBPAGES.map(({ id }) => ({
    id: `appearance-${id}`, route: `/settings?tab=config:appearance&page=${id}`, source: 'app/settings/appearance-settings.tsx',
  })),
  ...Object.entries(CONFIG_SUBPAGES).flatMap(([section, pages]) => pages.map(({ id }) => ({
    id: `settings-${section}-${id}`, route: `/settings?tab=config:${section}&page=${id}`, source: 'app/settings/config-settings.tsx',
  }))),
  ...Object.entries(OTHER_SUBPAGES).flatMap(([section, pages]) => pages.map(({ id }) => ({
    id: `settings-${section}-${id}`, route: `/settings?tab=${section}&page=${id}`, source: `app/settings/${section}-settings.tsx`,
  }))),
  ...['providers', 'keys', 'billing'].map(section => ({
    id: `settings-${section}`, route: `/settings?tab=${section}`, source: section === 'billing' ? 'app/settings/billing/index.tsx' : `app/settings/${section}-settings.tsx`,
  })),
]

const routeHeadings: Record<string, string> = {
  sessions: 'Sessions', capabilities: 'Capabilities', messaging: 'Telegram',
  webhooks: 'Webhook receiver disabled', artifacts: 'Artifacts',
  'scheduled-tasks': 'Scheduled jobs', profiles: 'Profiles', agents: 'No live subagents',
  'memory-map': 'Nothing learned yet', 'session-import': 'Continue from another app',
  transcript: 'Session transcript', review: 'Review changes', tasks: 'Tasks',
  bridge: 'Bridge session', rules: 'Global Rules', 'agent-catalog': 'Coding Agent Adapters',
  doctor: 'System Readiness Doctor',
  kanban: 'Kanban',
}

test('capture the active desktop surface inventory in actual Electron', async () => {
  test.setTimeout(1_200_000)
  allowErrorBanners()
  const phase = process.env.ARO_UI_AUDIT_PHASE ?? 'before'
  const outputRoot = process.env.ARO_UI_AUDIT_DIR ?? test.info().outputPath(phase)
  fs.mkdirSync(outputRoot, { recursive: true })
  const scales = (process.env.ARO_UI_AUDIT_SCALES ?? '1').split(',').map(Number)
  const inventory: unknown[] = []

  for (const scale of scales) {
    const fixture = await setupMockBackend({ deviceScaleFactor: scale })
    const { page } = fixture
    const runtimeErrors: string[] = []
    page.on('pageerror', error => runtimeErrors.push(error.message))

    try {
      await waitForAppReady(fixture, 120_000)
      const screen = await page.context().newCDPSession(page)
      await screen.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 880, deviceScaleFactor: scale, mobile: false })
      expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(scale, 2)
      let kanbanReady = false
      if (phase === 'after') {
        try {
          await page.evaluate(() => { window.location.hash = '/capabilities?tab=plugins' })
          const kanban = page.getByRole('switch', { name: 'Desktop: Kanban' })
          await kanban.click({ timeout: 15_000 })
          await expect(kanban).toHaveAttribute('aria-checked', 'true', { timeout: 15_000 })
          kanbanReady = true
        } catch (error) {
          console.log(`KANBAN ${scale}: optional activation could not be verified: ${String(error)}`)
        }
      }
      for (const mode of ['light', 'dark']) {
        await page.evaluate(() => { window.location.hash = '/settings?tab=config:appearance&page=theme' })
        const modeButton = page.getByRole('button', { name: mode === 'light' ? 'Light' : 'Dark', exact: true })
        await expect(modeButton).toBeVisible({ timeout: 30_000 })
        await modeButton.click()
        await expect(modeButton).toHaveAttribute('aria-pressed', 'true')
        for (const [index, surface] of [...pageSurfaces, ...settingsSurfaces].entries()) {
          const errorsBefore = runtimeErrors.length
          await page.evaluate(route => { window.location.hash = route }, surface.route)
          await page.waitForFunction(() => document.readyState === 'complete')
          await page.evaluate(() => document.fonts.ready)
          // Two painted frames allow route effects and theme propagation to settle.
          await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
          let captureStatus = 'captured'
          const heading = routeHeadings[surface.id]
          if (surface.id === 'kanban' && !kanbanReady) {
            captureStatus = 'conditional: Kanban plugin disabled in the default fixture'
          } else if (heading) {
            // Lazy route imports can take longer than two frames on a cold build.
            try {
              await page.getByText(heading, { exact: true }).filter({ visible: true }).first().waitFor({ state: 'visible', timeout: 15_000 })
            } catch {
              // Some empty-state labels are paragraphs; accept their real content.
              const textVisible = await page.getByText(heading, { exact: true }).first().isVisible().catch(() => false)
              if (!textVisible) { captureStatus = 'blocked: expected route content did not settle' }
            }
          }
          try {
            await page.locator('[role="status"][aria-label="Loading"], [data-slot="settings-content"] [data-slot="skeleton"]').filter({ visible: true }).first().waitFor({ state: 'hidden', timeout: 10_000 })
          } catch {
            captureStatus = 'blocked: loading state did not settle'
          }
          await page.evaluate(() => document.fonts.ready)
          if (surface.id === 'settings-about-updates' && phase === 'after') {
            const mark = page.locator('img[src$="aro-icon.svg"]').first()
            try {
              await expect.poll(() => mark.evaluate(img => (img as HTMLImageElement).naturalWidth), { timeout: 5_000 }).toBeGreaterThan(0)
            } catch {
              captureStatus = 'blocked: OLYQA brand mark did not load'
            }
          }
          const screenshot = `${String(index + 1).padStart(3, '0')}-${surface.id}-${mode}-${scale}.png`
          const screenshotPath = path.join(outputRoot, screenshot)
          await page.screenshot({ path: screenshotPath, animations: 'disabled' })
          const state = await page.evaluate(() => {
            const root = document.documentElement
            const body = document.body
            const visible = (el: Element) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
            return {
              route: window.location.hash,
              rootTheme: root.dataset.theme,
              dark: root.classList.contains('dark'),
              devicePixelRatio: window.devicePixelRatio,
              uiFont: getComputedStyle(body).fontFamily,
              headings: [...document.querySelectorAll('h1,h2,h3')].filter(visible).map(el => el.textContent),
              nestedThemes: [...document.querySelectorAll('[data-theme]')].filter(visible).map(el => ({ tag: el.tagName, theme: el.getAttribute('data-theme') })),
              alerts: [...document.querySelectorAll('[role="alert"]')].filter(visible).map(el => el.textContent),
              text: body.innerText,
              horizontalOverflow: body.scrollWidth > root.clientWidth + 1,
              roleFonts: ['input', 'textarea', 'code', '.cm-content', '.xterm', '[role="tab"]'].map(selector => {
                const element = [...document.querySelectorAll(selector)].find(visible)
                return { selector, font: element ? getComputedStyle(element).fontFamily : null }
              }),
            }
          })
          expect(state.devicePixelRatio).toBeCloseTo(scale, 2)
          inventory.push({ phase, scale, mode, ...surface, captureStatus, screenshot, ...state, errors: runtimeErrors.slice(errorsBefore) })
          fs.writeFileSync(path.join(outputRoot, 'capture-manifest.json'), JSON.stringify(inventory, null, 2))
          console.log(`CAPTURE ${phase} ${scale} ${mode} ${surface.id}`)
        }
      }
      // Compact layout is a separate observed state, not a claim about OS DPI.
      await page.evaluate(() => { window.location.hash = '/' })
      await screen.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 800, deviceScaleFactor: scale, mobile: false })
      expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(scale, 2)
      await expect(page.getByRole('navigation', { name: 'App navigation' })).toBeVisible()
      await page.screenshot({ path: path.join(outputRoot, `compact-${scale}.png`), animations: 'disabled' })
      const ax = await page.context().newCDPSession(page)
      fs.writeFileSync(path.join(outputRoot, `accessibility-${scale}.json`), JSON.stringify(await ax.send('Accessibility.getFullAXTree'), null, 2))
      await ax.detach()
      await screen.detach()
    } finally {
      await fixture.cleanup()
    }
  }
  expect(inventory.length).toBeGreaterThan(100)
})
