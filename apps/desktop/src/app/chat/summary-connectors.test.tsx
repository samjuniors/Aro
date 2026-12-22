import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { queryClient } from '@/lib/query-client'

import { SummaryConnectors } from './summary-connectors'

const api = vi.hoisted(() => ({ hosted: vi.fn(), local: vi.fn() }))

vi.mock('@/app/capabilities/connectors/data/rpc', () => ({ listConnectors: api.hosted }))
vi.mock('@/hermes', async importOriginal => ({ ...(await importOriginal<object>()), listMcpServers: api.local }))

const hosted = (connector: string, connected = true, enabled = true) => ({ connected, connector, enabled })
const local = (name: string, enabled = true) => ({ enabled, name })

const mount = () =>
  render(
    <MemoryRouter>
      <SummaryConnectors />
    </MemoryRouter>
  )

describe('SummaryConnectors', () => {
  beforeEach(() => {
    queryClient.clear()
    vi.stubGlobal('hermesDesktop', { api: vi.fn() })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('lists only what is connected and switched on, and expands past the first few', async () => {
    api.hosted.mockResolvedValue({
      available: true,
      connectors: [hosted('gmail'), hosted('slack', false), hosted('linear', true, false)]
    })
    api.local.mockResolvedValue({ servers: [local('alpha'), local('beta'), local('gamma'), local('off', false)] })
    mount()

    expect(await screen.findByRole('button', { name: /Gmail/ })).toBeDefined()
    expect(await screen.findByRole('button', { name: /Beta/ })).toBeDefined()
    expect(screen.queryByText(/Slack|Linear|Off/)).toBeNull()
    expect(screen.queryByText('Gamma')).toBeNull()

    fireEvent.click(screen.getByRole('button', { expanded: false }))
    expect(screen.getByText('Gamma')).toBeDefined()
  })

  it('offers to add one, rather than sample rows, when nothing is connected or the read fails', async () => {
    api.hosted.mockRejectedValue(new Error('signed out'))
    api.local.mockResolvedValue({ servers: [] })
    mount()

    expect(await screen.findByRole('button', { name: 'Add a connector' })).toBeDefined()
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })
})
