import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $pluginDecisions, $pluginRecords, dropPlugin, patchPlugin, publishPlugin } from '@/contrib/plugins-store'
import { queryClient } from '@/lib/query-client'
import { $agentPlugins, $agentPluginsStatus } from '@/store/agent-plugins'
import { $confirmRequest, settleConfirm } from '@/store/confirm'
import { $notifications } from '@/store/notifications'
import { $pluginInstallRequest, closePluginInstallRequest } from '@/store/plugin-install-request'
import { $connection } from '@/store/session'

import { PluginsTab } from './plugins-tab'

const requestGateway = vi.fn(async () => ({ plugins: [] }))

const connectionFixture = {
  baseUrl: 'http://localhost',
  isFullscreen: false,
  logs: [],
  nativeOverlayWidth: 0,
  token: '',
  windowButtonPosition: null,
  wsUrl: ''
}

vi.mock('@/app/gateway/hooks/use-gateway-request', () => ({
  useGatewayRequest: () => ({ requestGateway })
}))

const uninstallDiskPlugin = vi.fn(async (_id: string) => ({ ok: true }))

vi.mock('@/contrib/runtime-loader', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  uninstallDiskPlugin: (id: string) => uninstallDiskPlugin(id)
}))

// #96969: a Desktop switch whose feature also ships an agent toolset must
// reach the same PUT /api/tools/toolsets/{name} the Toolsets tab uses.
const setToolsetEnabled = vi.fn(async (..._args: unknown[]) => ({ enabled: true, name: 'kanban', ok: true }))
const getToolsets = vi.fn(async (..._args: unknown[]): Promise<{ enabled: boolean; name: string }[]> => [])

vi.mock('@/api/toolsets', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getToolsets: (...args: unknown[]) => getToolsets(...args),
  setToolsetEnabled: (...args: unknown[]) => setToolsetEnabled(...(args as Parameters<typeof setToolsetEnabled>))
}))

describe('PluginsTab', () => {
  beforeEach(() => {
    $pluginRecords.set({})
    $agentPlugins.set([])
    $agentPluginsStatus.set('ready')
    closePluginInstallRequest()
    requestGateway.mockClear()
    setToolsetEnabled.mockReset()
    setToolsetEnabled.mockResolvedValue({ enabled: true, name: 'kanban', ok: true })
    getToolsets.mockReset()
    getToolsets.mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
    $connection.set(null)
    queryClient.clear()
  })

  it('renders declared server pills and the unavailable sentence under the description', () => {
    $agentPlugins.set([
      {
        description: 'A test plugin',
        key: 'demo-plugin',
        name: 'demo-plugin',
        servers: [
          { name: 'ready-server', sentence: '', state: 'connected' },
          {
            name: 'setup-server',
            sentence: 'Example App is not installed. Install Example App, then try again.',
            state: 'missing_app'
          }
        ],
        source: 'git',
        status: 'enabled',
        version: '1.0.0'
      }
    ])

    render(<PluginsTab profile="workbot" />)

    expect(screen.getByTestId('server-pill-ready-server')).toBeTruthy()
    expect(screen.getByTestId('server-pill-setup-server')).toBeTruthy()
    expect(screen.getByText('Example App is not installed. Install Example App, then try again.')).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Agent: demo-plugin' }).getAttribute('aria-checked')).toBe('true')
  })

  it('hides bundled plugins (managed from their own surfaces)', () => {
    $agentPlugins.set([
      {
        description: '',
        key: 'image_gen/fal',
        name: 'fal',
        source: 'bundled',
        status: 'enabled',
        version: ''
      }
    ])

    render(<PluginsTab profile={null} />)

    expect(screen.queryByText('fal')).toBeNull()
    expect(screen.getByText(/No plugins yet/)).toBeTruthy()
  })

  // A desktop half can only be copied out of a backend that runs on THIS
  // machine; against a remote one the reconcile is a structural no-op, so the
  // row must say so instead of pending forever (#114079).
  it('marks a remote-backend desktop half unavailable instead of forever copying', () => {
    $connection.set({ ...connectionFixture, mode: 'remote' })
    $agentPlugins.set([
      {
        description: '',
        has_desktop_half: true,
        key: 'nous-prices',
        name: 'nous-prices',
        source: 'catalog',
        status: 'enabled',
        version: '1'
      }
    ])

    render(<PluginsTab profile={null} />)

    const detail = within(screen.getByRole('row', { name: /^nous-prices/ }))
    expect(detail.getByText('unavailable (remote backend)')).toBeTruthy()
    expect(detail.queryByText('copying…')).toBeNull()
  })

  it('keeps the pending desktop-half state on a local backend', () => {
    $agentPlugins.set([
      {
        description: '',
        has_desktop_half: true,
        key: 'nous-prices',
        name: 'nous-prices',
        source: 'catalog',
        status: 'enabled',
        version: '1'
      }
    ])

    render(<PluginsTab profile={null} />)

    const detail = within(screen.getByRole('row', { name: /^nous-prices/ }))
    expect(detail.getByText('copying…')).toBeTruthy()
    expect(detail.queryByText('unavailable (remote backend)')).toBeNull()
  })

  it('renders a unified package as ONE row with a Desktop switch and an Agent switch', () => {
    $pluginRecords.set({
      media: { id: 'media', name: 'Media Studio', kind: 'disk', status: 'loaded', packageName: 'hermes-media-studio' }
    })
    $agentPlugins.set([
      {
        description: '',
        key: 'hermes-media-studio',
        name: 'hermes-media-studio',
        source: 'git',
        status: 'disabled',
        version: '1'
      }
    ])

    render(<PluginsTab profile="workbot" scopeLabel="workbot" />)

    expect(screen.getAllByTestId(/^plugin-row-/)).toHaveLength(1)
    expect(screen.getByText('Agent + Desktop')).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Desktop: Media Studio' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'Agent: Media Studio' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getAllByText('Agent in workbot').length).toBeGreaterThan(0)
  })

  it('offers "Install here" for a desktop half whose agent half is not in the selected profile', async () => {
    $pluginRecords.set({
      media: {
        id: 'media',
        name: 'Media Studio',
        kind: 'disk',
        status: 'loaded',
        packageName: 'hermes-media-studio',
        packageOrigin: { repo: 'https://github.com/NousResearch/hermes-media-studio.git', sha: 'abc' }
      }
    })

    render(<PluginsTab profile="workbot" scopeLabel="workbot" />)

    expect(screen.queryByRole('switch', { name: /^Agent:/ })).toBeNull()
    screen.getByRole('button', { name: 'Install here' }).click()
    // Pre-filled from the package marker: repo + pinned sha, agent half only.
    await waitFor(() => {
      expect($pluginInstallRequest.get()).toMatchObject({
        legacyHint: 'agent',
        profile: 'workbot',
        repo: 'https://github.com/NousResearch/hermes-media-studio.git',
        sha: 'abc'
      })
    })
  })

  it('disables "Install here" when the package has no known origin (hand-copied folder)', () => {
    $pluginRecords.set({
      media: { id: 'media', name: 'Media Studio', kind: 'disk', status: 'loaded', packageName: 'hermes-media-studio' }
    })

    render(<PluginsTab profile="workbot" scopeLabel="workbot" />)

    expect((screen.getByRole('button', { name: 'Install here' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('loads the plugin list scoped to the selected profile', () => {
    render(<PluginsTab profile="workbot" />)

    expect(requestGateway).toHaveBeenCalledWith(
      'plugins.manage',
      expect.objectContaining({ action: 'list', profile: 'workbot' })
    )
  })

  it('toggles by canonical key through plugins.manage', async () => {
    $agentPlugins.set([
      {
        description: '',
        key: 'image_gen/legacy',
        name: 'Legacy plugin',
        source: 'user',
        status: 'disabled',
        version: '0.20.0'
      }
    ])
    requestGateway.mockResolvedValueOnce({
      ok: true,
      plugin: { key: 'image_gen/legacy', name: 'Legacy plugin', status: 'enabled' }
    } as never)

    render(<PluginsTab profile={null} />)

    screen.getByRole('switch', { name: 'Agent: Legacy plugin' }).click()

    await waitFor(() =>
      expect(requestGateway).toHaveBeenCalledWith(
        'plugins.manage',
        expect.objectContaining({ action: 'toggle', key: 'image_gen/legacy', enable: true })
      )
    )
  })

  it('renders keyless rows read-only (no name-addressed toggle RPC)', () => {
    // Name-addressed toggles flip every same-named plugin across category
    // dirs — pre-contract-v6 rows must never reach the RPC.
    $agentPlugins.set([
      {
        description: 'Returned by a pre-key backend',
        name: 'Legacy plugin',
        source: 'user',
        status: 'disabled',
        version: '0.20.0'
      }
    ])

    render(<PluginsTab profile={null} />)

    const toggle = screen.getByRole('switch', { name: 'Agent: Legacy plugin' })

    expect(toggle.hasAttribute('disabled') || toggle.getAttribute('aria-disabled') === 'true').toBe(true)

    toggle.click()

    expect(requestGateway).not.toHaveBeenCalledWith('plugins.manage', expect.objectContaining({ action: 'toggle' }))
  })

  // #96969: the Desktop Kanban switch enabled only this app's UI panel; the
  // agent-side kanban toolset stayed off, so the board existed but the agent
  // had no kanban tools. The switch must flip both, scoped to the profile the
  // page shows (the toolset is per-profile config), and refresh the Toolsets
  // tab's cache so its row repaints.
  it('enables the kanban agent toolset when the Desktop panel is switched on', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    // Panel currently off: clicking the switch turns it on.
    $pluginRecords.set({
      kanban: { id: 'kanban', name: 'Kanban', kind: 'bundled', status: 'disabled' }
    })

    render(<PluginsTab profile="workbot" scopeLabel="workbot" />)

    screen.getByRole('switch', { name: 'Desktop: Kanban' }).click()

    await waitFor(() => {
      expect(setToolsetEnabled).toHaveBeenCalledWith('kanban', true, 'workbot')
    })
    expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['toolsets-list'] }))
    invalidate.mockRestore()
  })

  it('disables the kanban agent toolset when the Desktop panel is switched off', async () => {
    // Panel currently on: clicking the switch turns it off.
    $pluginRecords.set({
      kanban: { id: 'kanban', name: 'Kanban', kind: 'bundled', status: 'loaded' }
    })

    render(<PluginsTab profile="workbot" scopeLabel="workbot" />)

    screen.getByRole('switch', { name: 'Desktop: Kanban' }).click()

    await waitFor(() => {
      expect(setToolsetEnabled).toHaveBeenCalledWith('kanban', false, 'workbot')
    })
  })

  describe('Desktop Kanban switch when the toolset write fails', () => {
    // A real loader handle, so the switch's `checked` (desktop.status) and the
    // persisted decision genuinely move when the panel is toggled.
    const publishKanban = (status: 'disabled' | 'loaded') =>
      publishPlugin(
        { id: 'kanban', name: 'Kanban', kind: 'bundled', status },
        { activate: () => patchPlugin('kanban', { status: 'loaded' }), deactivate: () => undefined }
      )

    const kanbanSwitch = () => screen.getByRole<HTMLButtonElement>('switch', { name: 'Desktop: Kanban' })
    const checked = () => kanbanSwitch().getAttribute('aria-checked')
    const notices = (kind: string) => $notifications.get().filter(n => n.kind === kind)
    const toolsetReads = (enabled: boolean) => [{ enabled, name: 'kanban' }]

    // Resolves once the write attempt (and any re-read) has settled.
    const settled = () => waitFor(() => expect(kanbanSwitch().disabled).toBe(false))

    beforeEach(() => {
      $pluginDecisions.set({})
      $notifications.set([])
      window.localStorage.clear()
    })

    afterEach(() => dropPlugin('kanban'))

    it('keeps panel and tools off when enabling is rejected, then retries', async () => {
      publishKanban('disabled')
      setToolsetEnabled.mockRejectedValueOnce(new Error('HTTP 500'))
      getToolsets.mockResolvedValueOnce(toolsetReads(false))

      render(<PluginsTab profile="workbot" scopeLabel="workbot" />)
      fireEvent.click(kanbanSwitch())
      await waitFor(() => expect(notices('error')).toHaveLength(1))
      await settled()

      expect(checked()).toBe('false')
      expect($pluginRecords.get().kanban.status).toBe('disabled')
      expect($pluginDecisions.get()).not.toHaveProperty('kanban')
      expect(window.localStorage.getItem('hermes.desktop.pluginDecisions.v2')).toBeNull()
      expect(notices('success')).toHaveLength(0)

      // Same intended value again, backend healthy: both halves turn on.
      fireEvent.click(kanbanSwitch())
      await waitFor(() => expect(checked()).toBe('true'))

      expect(setToolsetEnabled).toHaveBeenLastCalledWith('kanban', true, 'workbot')
      expect($pluginDecisions.get().kanban).toBe(true)
      expect(notices('success')).toHaveLength(1)
    })

    it('keeps panel and tools on when disabling is rejected, then retries', async () => {
      publishKanban('loaded')
      setToolsetEnabled.mockRejectedValueOnce(new Error('HTTP 500'))
      getToolsets.mockResolvedValueOnce(toolsetReads(true))

      render(<PluginsTab profile="workbot" scopeLabel="workbot" />)
      fireEvent.click(kanbanSwitch())
      await waitFor(() => expect(notices('error')).toHaveLength(1))
      await settled()

      expect(checked()).toBe('true')
      expect($pluginRecords.get().kanban.status).toBe('loaded')
      expect($pluginDecisions.get()).not.toHaveProperty('kanban')
      expect(notices('success')).toHaveLength(0)

      fireEvent.click(kanbanSwitch())
      await waitFor(() => expect(checked()).toBe('false'))

      expect(setToolsetEnabled).toHaveBeenLastCalledWith('kanban', false, 'workbot')
      expect($pluginDecisions.get().kanban).toBe(false)
      expect(notices('success')).toHaveLength(1)
    })

    it('follows the backend when a timed-out write actually committed', async () => {
      publishKanban('disabled')
      setToolsetEnabled.mockRejectedValueOnce(new Error('Request timed out'))
      getToolsets.mockResolvedValueOnce(toolsetReads(true))

      render(<PluginsTab profile="workbot" scopeLabel="workbot" />)
      fireEvent.click(kanbanSwitch())
      await waitFor(() => expect(checked()).toBe('true'))

      expect(getToolsets).toHaveBeenCalledWith('workbot')
      expect($pluginDecisions.get().kanban).toBe(true)
      expect(notices('error')).toHaveLength(0)
    })

    it('leaves the panel alone and stays retryable when the outcome is unknown', async () => {
      publishKanban('loaded')
      setToolsetEnabled.mockRejectedValueOnce(new Error('Request timed out'))
      getToolsets.mockRejectedValueOnce(new Error('Request timed out'))

      render(<PluginsTab profile="workbot" scopeLabel="workbot" />)
      fireEvent.click(kanbanSwitch())
      await waitFor(() => expect(notices('error')).toHaveLength(1))
      await settled()

      expect(checked()).toBe('true')
      expect($pluginRecords.get().kanban.status).toBe('loaded')
      expect($pluginDecisions.get()).not.toHaveProperty('kanban')
      expect(notices('success')).toHaveLength(0)
    })
  })

  it('leaves toolsets alone for desktop plugins with no agent toolset', () => {
    $pluginRecords.set({
      media: { id: 'media', name: 'Media Studio', kind: 'disk', status: 'loaded' }
    })

    render(<PluginsTab profile="workbot" scopeLabel="workbot" />)

    screen.getByRole('switch', { name: 'Desktop: Media Studio' }).click()

    expect(setToolsetEnabled).not.toHaveBeenCalled()
  })
})

describe('PluginsTab catalog UX', () => {
  beforeEach(() => {
    $agentPlugins.set([])
    $agentPluginsStatus.set('ready')
    closePluginInstallRequest()
    requestGateway.mockClear()
  })

  afterEach(cleanup)

  it('shows an Update chip when the catalog pin moved past the installed SHA', () => {
    $agentPlugins.set([
      {
        catalog_name: 'demo-weather',
        catalog_sha: 'b'.repeat(40),
        catalog_tier: 'community',
        description: '',
        installed_sha: 'a'.repeat(40),
        key: 'demo-weather',
        name: 'demo-weather',
        source: 'git',
        status: 'enabled',
        update_available: true,
        version: '1.0.0'
      }
    ])

    render(<PluginsTab profile={null} />)

    expect(screen.getByRole('button', { name: `Update to ${'b'.repeat(8)}` })).toBeTruthy()
  })

  it('re-pins through plugins.manage update when the chip is clicked', async () => {
    $agentPlugins.set([
      {
        catalog_name: 'demo-weather',
        catalog_sha: 'b'.repeat(40),
        catalog_tier: 'community',
        description: '',
        installed_sha: 'a'.repeat(40),
        key: 'demo-weather',
        name: 'demo-weather',
        source: 'git',
        status: 'enabled',
        update_available: true,
        version: '1.0.0'
      }
    ])
    requestGateway.mockResolvedValue({ ok: true, unchanged: false, plugins: [] } as never)

    render(<PluginsTab profile="workbot" />)

    screen.getByRole('button', { name: `Update to ${'b'.repeat(8)}` }).click()

    await waitFor(() =>
      expect(requestGateway).toHaveBeenCalledWith(
        'plugins.manage',
        expect.objectContaining({ action: 'update', name: 'demo-weather', profile: 'workbot' })
      )
    )
  })

  it('uninstalls through plugins.manage remove only after the confirm dialog is accepted', async () => {
    $agentPlugins.set([
      {
        description: '',
        key: 'demo-weather',
        name: 'demo-weather',
        source: 'git',
        status: 'enabled',
        version: '1.0.0'
      }
    ])
    requestGateway.mockResolvedValue({ ok: true, name: 'demo-weather', plugins: [] } as never)

    render(<PluginsTab profile="workbot" />)

    screen.getByRole('button', { name: 'Uninstall: demo-weather' }).click()

    // The click only asks; nothing is deleted until the destructive confirm is answered.
    await waitFor(() => expect($confirmRequest.get()?.title).toContain('demo-weather'))
    expect(requestGateway).not.toHaveBeenCalledWith('plugins.manage', expect.objectContaining({ action: 'remove' }))

    settleConfirm(true)

    await waitFor(() =>
      expect(requestGateway).toHaveBeenCalledWith(
        'plugins.manage',
        expect.objectContaining({ action: 'remove', name: 'demo-weather', profile: 'workbot' })
      )
    )
    await waitFor(() => expect(screen.queryByText('demo-weather')).toBeNull())
  })

  it('uninstalls a standalone desktop plugin through Electron only after the confirm dialog is accepted', async () => {
    $pluginRecords.set({
      clock: { id: 'clock', name: 'Clock', kind: 'disk', status: 'loaded', file: '/h/desktop-plugins/clock/plugin.js' }
    })
    uninstallDiskPlugin.mockClear()

    render(<PluginsTab profile={null} />)

    screen.getByRole('button', { name: 'Uninstall: Clock' }).click()

    await waitFor(() => expect($confirmRequest.get()?.title).toContain('Clock'))
    expect(uninstallDiskPlugin).not.toHaveBeenCalled()

    settleConfirm(true)

    await waitFor(() => expect(uninstallDiskPlugin).toHaveBeenCalledWith('clock'))
    // Nothing goes over the gateway: this half lives in this app, not the profile.
    expect(requestGateway).not.toHaveBeenCalledWith('plugins.manage', expect.objectContaining({ action: 'remove' }))
  })

  it('offers no desktop Uninstall for a bundled plugin or a unified package half', () => {
    $pluginRecords.set({
      bots: { id: 'bots', name: 'Bot Mode', kind: 'bundled', status: 'loaded' },
      media: { id: 'media', name: 'Media Studio', kind: 'disk', status: 'loaded', packageName: 'hermes-media-studio' }
    })

    render(<PluginsTab profile={null} />)

    expect(screen.getByText('Bot Mode')).toBeTruthy()
    expect(screen.getByText('Media Studio')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Uninstall:/ })).toBeNull()
  })

  it('offers no Uninstall for a pip-installed (entrypoint) agent plugin', () => {
    $agentPlugins.set([
      { description: '', key: 'demo-tool', name: 'demo-tool', source: 'entrypoint', status: 'enabled', version: '' }
    ])

    render(<PluginsTab profile={null} />)

    expect(screen.getByText('demo-tool')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Uninstall: demo-tool' })).toBeNull()
  })

  it('refuses a catalog pick that is already installed and current', async () => {
    $agentPlugins.set([
      {
        catalog_name: 'demo-weather',
        description: '',
        installed_sha: 'a'.repeat(40),
        key: 'demo-weather',
        name: 'demo-weather',
        source: 'git',
        status: 'enabled',
        update_available: false,
        version: '1.0.0'
      }
    ])

    render(<PluginsTab profile={null} />)

    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          name: 'demo-weather',
          repo: 'https://github.com/example/demo-weather',
          type: 'hermes-plugin-pick'
        },
        origin: 'https://hermes-agent.nousresearch.com'
      })
    )

    // The modal must NOT open — the pick is refused with a toast.
    await new Promise(resolve => setTimeout(resolve, 20))
    expect($pluginInstallRequest.get()).toBeNull()
  })


  it('keeps the desktop plugins usable when the agent list fails to load', async () => {
    requestGateway.mockRejectedValueOnce(new Error('backend down'))
    publishPlugin({ id: 'my-panel', kind: 'disk', name: 'My panel', packageName: 'my-panel', status: 'loaded' })

    render(<PluginsTab profile={null} />)

    expect(await screen.findByText('Could not load agent plugins')).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Desktop: My panel' })).toBeTruthy()
    // The agent half is unknown here, not missing.
    expect(screen.queryByRole('button', { name: 'Install here' })).toBeNull()
  })
})
