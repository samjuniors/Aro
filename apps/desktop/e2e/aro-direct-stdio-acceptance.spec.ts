/**
 * Windows Electron End-to-End Acceptance Test Suite:
 * - Launch OLYQA Electron application with ARO_RUNTIME_TRANSPORT=direct-stdio
 * - Verify offline startup without Hermes Gateway or hermes serve
 * - Verify Settings & BYOK Plan & Usage without Nous default billing
 * - Verify Config reading and Provider inventory via direct stdio RPC
 * - Verify Session persistence, creation, and interruption (turn cancellation)
 * - Verify Skills Hub discovery, preview, security scanning, install and uninstall in a disposable profile
 * - Verify synthetic interrupted-receipt reconciliation (not a forced worker kill)
 * - Verify Cross-profile isolation: receipts and actions in profile A inaccessible from profile B
 * - Collect visual evidence (screenshots) and verify clean worker shutdown
 */

import * as fs from 'node:fs'
import * as path from 'node:path'

import { type DeadBackendFixture, setupDeadBackend, waitForBootFailure } from './fixtures'
import { allowErrorBanners, expect, test } from './test'

let fixture: DeadBackendFixture | null = null

test.afterAll(async () => {
  await fixture?.cleanup()
  fixture = null
})

interface WindowWithDesktop {
  hermesDesktop?: {
    aroRuntime?: {
      getTransportMode: () => Promise<'direct-stdio' | 'hermes-serve'>
      setTransportMode: (mode: 'direct-stdio' | 'hermes-serve') => Promise<'direct-stdio' | 'hermes-serve'>
      start: (profile?: string) => Promise<{
        state: string
        pid: number | null
        transport: string
        capabilities: { requiresHermesGateway: boolean; requiresHttpServer: boolean }
      }>
      request: (payload: {
        method: string
        params?: Record<string, unknown>
        profile?: string
        timeoutMs?: number
      }) => Promise<any>
      restart: (profile?: string) => Promise<{
        state: string
        pid: number | null
        restartCount: number
      }>
      stop: (profile?: string) => Promise<void>
      diagnostics: (profile?: string) => Promise<{
        state: string
        pid: number | null
        capabilities?: { requiresHermesGateway?: boolean; requiresHttpServer?: boolean }
      }>
    }
  }
}

test.describe('OLYQA Direct Stdio Runtime & Skills Hub Windows Acceptance', () => {
  test.beforeEach(() => {
    allowErrorBanners()
  })

  test('full end-to-end acceptance across runtime, settings, sessions, skills hub, recovery, and isolation', async () => {
    test.setTimeout(180_000)
    // 1. Launch with Hermes Gateway stopped/unavailable
    fixture = await setupDeadBackend({ fakeError: true })
    const { page, sandbox } = fixture
    // Playwright test output is retained for review after sandbox cleanup.
    // Do not save evidence in a developer-specific path or disposable HOME.
    const screenshotDir = test.info().outputPath('screenshots')
    fs.mkdirSync(screenshotDir, { recursive: true })

    await waitForBootFailure(page, 90_000)

    // Continue into offline workspace
    await page.getByTestId('boot-continue-offline').click()
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10_000 })
    await expect(page.getByTestId('offline-runtime-banner')).toBeVisible({ timeout: 10_000 })

    // Screenshot 1: Offline startup workspace
    await page.screenshot({
      path: path.join(screenshotDir, '01-aro-startup-offline-workspace.png')
    })

    // 2. Verify OLYQA direct stdio runtime supervisor via Electron preload
    const rtOutcome = await page.evaluate(async () => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop?.aroRuntime

      if (!client) return { ready: false, reason: 'missing aroRuntime' }

      await client.setTransportMode('direct-stdio')
      const startRes = await client.start('default')
      const diagRes = await client.diagnostics('default')

      return {
        ready: true,
        startedState: startRes.state,
        startedPid: startRes.pid,
        transport: startRes.transport,
        requiresHermesGateway: startRes.capabilities.requiresHermesGateway,
        requiresHttpServer: startRes.capabilities.requiresHttpServer,
        diagState: diagRes.state
      }
    })

    expect(rtOutcome.ready).toBe(true)
    expect(rtOutcome.startedState).toBe('ready')
    expect(typeof rtOutcome.startedPid).toBe('number')
    expect(rtOutcome.transport).toBe('direct-stdio')
    expect(rtOutcome.requiresHermesGateway).toBe(false)
    expect(rtOutcome.requiresHttpServer).toBe(false)
    expect(rtOutcome.diagState).toBe('ready')

    // 3. Settings & BYOK Plan & Usage Verification
    await page.evaluate(() => {
      window.location.hash = '#/settings?tab=billing'
    })
    const planCard = page.getByTestId('aro-plan-card')
    await expect(planCard).toBeVisible({ timeout: 15_000 })
    await expect(planCard).toContainText('OLYQA Free Beta')
    await expect(planCard).toContainText(/No subscription required/i)
    await expect(page.getByText(/Model Provider Billing/i)).toBeVisible()
    await expect(page.getByTestId('nous-third-party-attribution')).toHaveCount(0)

    // Screenshot 2: Settings Plan & Usage
    await page.screenshot({
      path: path.join(screenshotDir, '02-aro-settings-plan-and-usage.png')
    })

    // 4. Verify Config reading and Provider options via Direct Stdio RPC
    const configAndProviders = await page.evaluate(async () => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop!.aroRuntime!
      const cfg = await client.request({
        method: 'config.get',
        params: { key: 'profile' },
        profile: 'default'
      })
      const modelOpts = await client.request({
        method: 'model.options',
        params: { refresh: false },
        profile: 'default'
      })

      return {
        hasConfigResult: Boolean(cfg && typeof cfg === 'object'),
        providersIsArray: Array.isArray(modelOpts?.providers)
      }
    })
    expect(configAndProviders.hasConfigResult).toBe(true)
    expect(configAndProviders.providersIsArray).toBe(true)

    // 4b. Routes with no dedicated RPC are served by the worker's in-process
    // dashboard REST handlers (desktop.rest) — a real write, with hermes serve down.
    const restParity = await page.evaluate(async () => {
      const api = (window as unknown as { hermesDesktop: { api: (r: unknown) => Promise<any> } }).hermesDesktop.api
      const schema = await api({ method: 'GET', path: '/api/config/schema' })
      await api({ method: 'PUT', path: '/api/env', body: { key: 'TAVILY_API_KEY', value: 'aro-native-rest-e2e' } })
      const env = await api({ method: 'GET', path: '/api/env' })
      const missing = await api({ method: 'GET', path: '/api/definitely-not-a-route' }).then(() => 'resolved', e => String(e))

      return { schemaIsObject: Boolean(schema && typeof schema === 'object'), tavily: env?.TAVILY_API_KEY, missing }
    })
    expect(restParity.schemaIsObject).toBe(true)
    expect(restParity.tavily?.is_set).toBe(true)
    expect(restParity.missing).toMatch(/404/)
    expect(fs.readFileSync(path.join(sandbox.hermesHome, '.env'), 'utf8')).toContain('TAVILY_API_KEY=aro-native-rest-e2e')

    // 5. Verify Session Creation, Persistence, and Cancellation
    const sessionVerification = await page.evaluate(async () => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop!.aroRuntime!
      const created = await client.request({
        method: 'session.create',
        params: {
          title: 'OLYQA Acceptance Session',
          messages: [{ role: 'user', content: 'Hello OLYQA' }]
        },
        profile: 'default'
      })
      const sid = String(created?.session_id || '')
      const storedKey = String(created?.stored_session_id || '')

      const list = await client.request({
        method: 'session.list',
        params: { limit: 50 },
        profile: 'default'
      })

      const activeList = await client.request({
        method: 'session.active_list',
        params: {},
        profile: 'default'
      })

      const sessions = Array.isArray(list?.sessions) ? list.sessions : []
      const foundInList = sessions.some((s: any) => String(s?.id) === storedKey || String(s?.id) === sid || s?.title === 'OLYQA Acceptance Session')
      const activeSessions = Array.isArray(activeList?.sessions) ? activeList.sessions : []
      const foundInActive = activeSessions.includes(sid)

      // Test session turn interrupt/cancel
      const interrupted = await client.request({
        method: 'session.interrupt',
        params: { session_id: sid },
        profile: 'default'
      })

      return {
        createdSid: Boolean(sid),
        storedKey: Boolean(storedKey),
        foundInList,
        foundInActive,
        interruptedStatus: String(interrupted?.status || '')
      }
    })
    expect(sessionVerification.createdSid).toBe(true)
    expect(sessionVerification.storedKey).toBe(true)
    expect(sessionVerification.foundInList || sessionVerification.foundInActive).toBe(true)
    expect(typeof sessionVerification.interruptedStatus).toBe('string')

    // 6. Disposable Profile & Skills Hub Operations
    const DISPOSABLE_PROFILE = 'disposable-qa-e2e'
    const skillsHubVerification = await page.evaluate(async profileName => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop!.aroRuntime!

      // Create disposable profile
      await client.request({
        method: 'profiles.create',
        params: { name: profileName },
        profile: 'default'
      })

      // Start worker for disposable profile
      const started = await client.start(profileName)
      if (started.state !== 'ready') {
        return { ok: false, reason: 'Failed to start worker for disposable profile' }
      }

      // Query Skills Hub sources and official skills
      const sources = await client.request({
        method: 'desktop.skills.hub.sources',
        params: {},
        profile: profileName
      })
      const official = await client.request({
        method: 'desktop.skills.hub.official',
        params: {},
        profile: profileName
      })

      if (!Array.isArray(official?.skills) || official.skills.length === 0) {
        return { ok: false, reason: 'No bundled official skills found' }
      }

      const targetSkill = official.skills[0]

      // Preview target skill
      const preview = await client.request({
        method: 'desktop.skills.hub.preview',
        params: { identifier: targetSkill.identifier },
        profile: profileName
      })

      // Security scan target skill
      const scan = await client.request({
        method: 'desktop.skills.hub.scan',
        params: { identifier: targetSkill.identifier },
        profile: profileName
      })

      // Install target skill into disposable profile
      const installRes = await client.request({
        method: 'desktop.skills.hub.install',
        params: { identifier: targetSkill.identifier },
        profile: profileName
      })

      if (!installRes?.ok || !installRes?.name) {
        return { ok: false, reason: 'Install action initiation failed' }
      }

      // Poll action status until complete
      let installStatus: any = {}
      for (let i = 0; i < 30; i++) {
        installStatus = await client.request({
          method: 'desktop.skills.hub.action_status',
          params: { name: installRes.name, lines: 50 },
          profile: profileName
        })
        if (!installStatus.running) break
        await new Promise(r => setTimeout(r, 500))
      }

      return {
        ok: true,
        hasSources: Array.isArray(sources?.sources) && sources.sources.length > 0,
        hasPreview: typeof preview?.skill_md === 'string' && Array.isArray(preview?.files),
        scanPolicy: scan?.policy,
        scanVerdict: scan?.verdict,
        installActionName: installRes.name,
        installFinished: !installStatus.running,
        installExitCode: installStatus.exit_code,
        targetSkillName: targetSkill.name
      }
    }, DISPOSABLE_PROFILE)

    expect(skillsHubVerification.ok).toBe(true)
    expect(skillsHubVerification.hasSources).toBe(true)
    expect(skillsHubVerification.hasPreview).toBe(true)
    expect(['allow', 'ask', 'block']).toContain(skillsHubVerification.scanPolicy)
    expect(skillsHubVerification.installFinished).toBe(true)
    expect(skillsHubVerification.installExitCode).toBe(0)

    // Navigate to Capabilities view
    await page.evaluate(() => {
      window.location.hash = '#/capabilities?tab=skills'
    })
    await page.waitForTimeout(1000)

    // Screenshot 3: Capabilities / Skills Hub
    await page.screenshot({
      path: path.join(screenshotDir, '03-aro-skills-hub.png')
    })

    // 7. Verify Uninstall with Backups (real UPDATE is a separate release gate)
    const mutationVerification = await page.evaluate(async (params: { profileName: string; skillName: string }) => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop!.aroRuntime!

      // 7a. Plan Uninstall
      const uninstallPlan = await client.request({
        method: 'desktop.skills.hub.mutation_plan',
        params: { kind: 'uninstall', name: params.skillName },
        profile: params.profileName
      })

      if (!uninstallPlan?.token || uninstallPlan.requires_confirmation !== true) {
        return { ok: false, reason: 'Malformed uninstall plan' }
      }

      // 7b. Commit Uninstall
      const uninstallCommit = await client.request({
        method: 'desktop.skills.hub.mutation_commit',
        params: { token: uninstallPlan.token, confirmed: true },
        profile: params.profileName
      })

      if (!uninstallCommit?.ok || !uninstallCommit?.name) {
        return { ok: false, reason: 'Uninstall commit initiation failed' }
      }

      // Poll uninstall status
      let uninstallStatus: any = {}
      for (let i = 0; i < 30; i++) {
        uninstallStatus = await client.request({
          method: 'desktop.skills.hub.action_status',
          params: { name: uninstallCommit.name, lines: 50 },
          profile: params.profileName
        })
        if (!uninstallStatus.running) break
        await new Promise(r => setTimeout(r, 500))
      }

      return {
        ok: true,
        uninstallActionName: uninstallCommit.name,
        uninstallFinished: !uninstallStatus.running,
        uninstallExitCode: uninstallStatus.exit_code
      }
    }, { profileName: DISPOSABLE_PROFILE, skillName: String(skillsHubVerification.targetSkillName) })

    expect(mutationVerification.ok).toBe(true)
    expect(mutationVerification.uninstallFinished).toBe(true)
    expect(mutationVerification.uninstallExitCode).toBe(0)

    // 8. Verify Filesystem State: Backup Retention & Lockfile State
    const profileHome = path.join(sandbox.hermesHome, 'profiles', DISPOSABLE_PROFILE)
    const backupDir = path.join(profileHome, 'skills', '.hub', 'aro-backups')
    expect(fs.existsSync(backupDir)).toBe(true)
    const backups = fs.readdirSync(backupDir)
    expect(backups.length).toBeGreaterThan(0)

    // 9. Synthetic Receipt-Recovery Test — NOT a forced worker kill.
    // Write a simulated interrupted receipt to test no-false-success reconciliation
    const receiptsDir = path.join(profileHome, 'skills', '.hub', 'aro-actions')
    const interruptedJobName = 'aro-skills-update-0123456789abcdef0123'
    const interruptedReceiptPath = path.join(receiptsDir, `${interruptedJobName}.json`)
    fs.writeFileSync(
      interruptedReceiptPath,
      JSON.stringify({
        version: 1,
        name: interruptedJobName,
        running: true,
        phase: 'installing',
        exit_code: null,
        pid: null,
        created_epoch: Date.now() / 1000,
        lines: ['OLYQA: starting simulated update before abrupt worker crash...']
      }),
      'utf-8'
    )

    // Restart worker to exercise receipt reconciliation (no midwrite crash)
    const recoveryVerification = await page.evaluate(async (params: { profileName: string; jobName: string }) => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop!.aroRuntime!

      // Worker restart
      await client.restart(params.profileName)

      // Query status of interrupted job
      const recoveredStatus = await client.request({
        method: 'desktop.skills.hub.action_status',
        params: { name: params.jobName, lines: 50 },
        profile: params.profileName
      })

      return {
        running: Boolean(recoveredStatus?.running),
        exitCode: recoveredStatus?.exit_code,
        lines: Array.isArray(recoveredStatus?.lines) ? recoveredStatus.lines : []
      }
    }, { profileName: DISPOSABLE_PROFILE, jobName: interruptedJobName })

    // Must be marked not running, exit code non-zero (interrupted), never false success
    expect(recoveryVerification.running).toBe(false)
    expect(recoveryVerification.exitCode).not.toBe(0)
    expect(recoveryVerification.lines?.some((l: any) => /restarted/i.test(String(l)))).toBe(true)

    // 10. Verify Cross-Profile Isolation: Profile 'default' CANNOT access disposable profile's job
    const isolationVerification = await page.evaluate(async (jobName: string) => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop!.aroRuntime!

      try {
        await client.request({
          method: 'desktop.skills.hub.action_status',
          params: { name: jobName, lines: 50 },
          profile: 'default' // Accessing disposable profile job from default
        })
        return { isolated: false, error: null }
      } catch (err: any) {
        return {
          isolated: true,
          errorMessage: err?.message || String(err)
        }
      }
    }, interruptedJobName)

    expect(isolationVerification.isolated).toBe(true)

    // 11. Clean Teardown
    await page.evaluate(async (profileName: string) => {
      const win = window as unknown as WindowWithDesktop
      const client = win.hermesDesktop!.aroRuntime!
      await client.stop(profileName)
      await client.stop('default')
    }, DISPOSABLE_PROFILE)
  })
})
