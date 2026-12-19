/**
 * Windows Electron E2E acceptance test:
 *   - Clean OLYQA launch without Hermes Gateway or Nous account
 *   - Offline workspace navigation without endless spinner
 *   - OLYQA Free Beta BYOK Plan & Usage renders without Nous as default billing
 *   - OLYQA direct stdio runtime IPC bridge is exposed through preload
 *
 * Prerequisite: `node apps/desktop/scripts/build.mjs` must have built dist/.
 */

import { type DeadBackendFixture, setupDeadBackend, waitForBootFailure } from './fixtures'
import { allowErrorBanners, expect, test } from './test'

let fixture: DeadBackendFixture | null = null

test.afterAll(async () => {
  await fixture?.cleanup()
  fixture = null
})

test.describe('OLYQA independence from Hermes Gateway and Nous Billing', () => {
  test.beforeEach(() => {
    allowErrorBanners()
  })

  test('launches offline, exposes OLYQA runtime IPC, and renders OLYQA Free Beta Plan & Usage without Nous default billing', async () => {
    fixture = await setupDeadBackend({ fakeError: true })
    const { page } = fixture

    await waitForBootFailure(page, 90_000)

    // 1. Continue into workspace offline without Hermes Gateway or Nous account.
    await page.getByTestId('boot-continue-offline').click()
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10_000 })
    await expect(page.getByTestId('offline-runtime-banner')).toBeVisible({ timeout: 10_000 })

    // 2. Verify Electron preload exposes OLYQA-owned runtime supervisor IPC & transport switching.
    const runtimeBridge = await page.evaluate(async () => {
      const desktop = (
        window as unknown as {
          hermesDesktop?: {
            aroRuntime?: {
              getTransportMode: () => Promise<'direct-stdio' | 'hermes-serve'>
              setTransportMode: (mode: 'direct-stdio' | 'hermes-serve') => Promise<'direct-stdio' | 'hermes-serve'>
              diagnostics: (profile?: string) => Promise<{
                state: string
                capabilities: { requiresHermesGateway?: boolean }
              }>
            }
          }
        }
      ).hermesDesktop
      const rt = desktop?.aroRuntime

      if (!rt) {
        return { present: false }
      }

      const initialMode = await rt.getTransportMode()
      const switched = await rt.setTransportMode('direct-stdio')
      const diag = await rt.diagnostics('default')
      await rt.setTransportMode(initialMode)

      return {
        present: true,
        initialMode,
        switched,
        state: diag.state,
        requiresHermesGateway: diag.capabilities.requiresHermesGateway
      }
    })

    expect(runtimeBridge.present).toBe(true)
    expect(runtimeBridge.switched).toBe('direct-stdio')
    expect(runtimeBridge.requiresHermesGateway).toBe(false)

    // 3. Navigate to Settings -> Plan & Usage while offline; verify OLYQA Free Beta (BYOK)
    //    and confirm Nous never appears as OLYQA's default billing account.
    await page.evaluate(() => {
      window.location.hash = '#/settings?tab=billing'
    })

    const planCard = page.getByTestId('aro-plan-card')
    await expect(planCard).toBeVisible({ timeout: 15_000 })
    await expect(planCard).toContainText('OLYQA Free Beta')
    await expect(planCard).toContainText(/No subscription required/i)
    await expect(page.getByText(/Model Provider Billing/i)).toBeVisible()
    await expect(page.getByTestId('nous-third-party-attribution')).toHaveCount(0)

    // 4. Live direct stdio worker test WITHOUT hermes serve or Hermes Gateway:
    //    Electron main -> AroRuntimeSupervisor -> python -u -m tui_gateway.entry -> RPC -> clean restart -> stop.
    const liveWorker = await page.evaluate(async () => {
      const rt = (
        window as unknown as {
          hermesDesktop?: {
            aroRuntime?: {
              start: (profile?: string) => Promise<{
                state: string
                pid: number | null
                transport: string
                capabilities: { requiresHermesGateway: boolean; requiresHttpServer: boolean }
              }>
              request: <T = unknown>(payload: {
                method: string
                params?: Record<string, unknown>
                profile?: string
              }) => Promise<T>
              restart: (profile?: string) => Promise<{
                state: string
                pid: number | null
                restartCount: number
              }>
              stop: (profile?: string) => Promise<void>
              diagnostics: (profile?: string) => Promise<{ state: string; pid: number | null }>
            }
          }
        }
      ).hermesDesktop?.aroRuntime

      if (!rt) {
        return { ok: false, reason: 'missing aroRuntime bridge' }
      }

      const started = await rt.start('default')
      const sessionsBefore = await rt.request<{ sessions?: unknown[] }>({
        method: 'session.list',
        params: {},
        profile: 'default'
      })
      const restarted = await rt.restart('default')
      const sessionsAfter = await rt.request<{ sessions?: unknown[] }>({
        method: 'session.list',
        params: {},
        profile: 'default'
      })
      await rt.stop('default')
      const stopped = await rt.diagnostics('default')

      return {
        ok: true,
        startedState: started.state,
        startedPid: started.pid,
        transport: started.transport,
        requiresHermesGateway: started.capabilities.requiresHermesGateway,
        requiresHttpServer: started.capabilities.requiresHttpServer,
        hasSessionsArrayBefore: Array.isArray(sessionsBefore?.sessions),
        restartedState: restarted.state,
        restartedPid: restarted.pid,
        hasSessionsArrayAfter: Array.isArray(sessionsAfter?.sessions),
        stoppedState: stopped.state
      }
    })

    expect(liveWorker.ok).toBe(true)
    expect(liveWorker.startedState).toBe('ready')
    expect(typeof liveWorker.startedPid).toBe('number')
    expect(liveWorker.transport).toBe('direct-stdio')
    expect(liveWorker.requiresHermesGateway).toBe(false)
    expect(liveWorker.requiresHttpServer).toBe(false)
    expect(liveWorker.hasSessionsArrayBefore).toBe(true)
    expect(liveWorker.restartedState).toBe('ready')
    expect(typeof liveWorker.restartedPid).toBe('number')
    expect(liveWorker.restartedPid).not.toBe(liveWorker.startedPid)
    expect(liveWorker.hasSessionsArrayAfter).toBe(true)
    expect(liveWorker.stoppedState).toBe('stopped')
  })
})
