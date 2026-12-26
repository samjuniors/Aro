/**
 * The Bot Mode Skills Hub hides the external Hermes docs iframe in OLYQA builds
 * and drives search + install directly via the native `skills.manage` flow.
 */

import type * as HermesSdk from '@hermes/plugin-sdk'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { translateBots } from './i18n-test-helper'

const mocks = vi.hoisted(() => ({
  notify: vi.fn(),
  notifyError: vi.fn(),
  request: vi.fn(async (_method: string, params: Record<string, unknown>) =>
    params.action === 'search'
      ? { results: [{ description: 'Search the web', name: 'web-research' }] }
      : {}
  ),
  requestProfile: vi.fn(async (_route: unknown, _method: string, params: Record<string, unknown>) =>
    params.action === 'search'
      ? { results: [{ description: 'Search the web', name: 'web-research' }] }
      : {}
  )
}))

vi.mock('@hermes/plugin-sdk', async importOriginal => {
  const original = await importOriginal<typeof HermesSdk>()

  return {
    ...original,
    usePluginI18n: () => translateBots,
    host: {
      ...original.host,
      notify: mocks.notify,
      notifyError: mocks.notifyError,
      request: mocks.request,
      requestProfile: mocks.requestProfile
    }
  }
})

const { HubSkillsSection } = await import('./skills-hub')

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  cleanup()
})

describe('HubSkillsSection (OLYQA native search only)', () => {
  it('hides the external Hermes docs iframe and browse toggle', () => {
    const { container } = render(<HubSkillsSection />)

    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.queryByRole('button', { name: /browse the full hub/i })).toBeNull()
  })

  it('searches and installs via native skills.manage', async () => {
    render(<HubSkillsSection />)

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'web' } })
    fireEvent.click(screen.getByRole('button', { name: /search/i }))

    const installButton = await screen.findByRole('button', { name: /web-research/i })
    fireEvent.click(installButton)

    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith('skills.manage', {
        action: 'install',
        query: 'web-research'
      })
    )
  })

  it('routes source-scoped bot installs through the owning connection', async () => {
    render(
      <HubSkillsSection
        bot={{
          name: 'worker',
          remoteSource: true,
          route: {
            connectionId: 'remote-a',
            mode: 'remote',
            profile: 'worker',
            targetProfile: 'backend-worker'
          },
          sourceScoped: true
        }}
      />
    )

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'web' } })
    fireEvent.click(screen.getByRole('button', { name: /search/i }))

    const installButton = await screen.findByRole('button', { name: /web-research/i })
    fireEvent.click(installButton)

    await waitFor(() =>
      expect(mocks.requestProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId: 'remote-a',
          mode: 'remote',
          profile: 'worker',
          targetProfile: 'backend-worker'
        }),
        'skills.manage',
        {
          action: 'install',
          profile: 'backend-worker',
          query: 'web-research'
        }
      )
    )
  })
})
