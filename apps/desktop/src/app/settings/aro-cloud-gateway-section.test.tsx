import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $activeGatewayProfile } from '@/store/profile'

import { AroCloudGatewaySection } from './aro-cloud-gateway-section'

describe('AroCloudGatewaySection', () => {
  afterEach(() => {
    cleanup()
    delete (window as any).aroDesktop
    $activeGatewayProfile.set('default')
  })

  it('renders Google sign-in button when signed out and signs in successfully', async () => {
    let currentAccount: any = null

    const mockLogin = vi.fn().mockImplementation(async () => {
      currentAccount = {
        uid: 'test_uid_123',
        email: 'developer@aro.test',
        displayName: 'OLYQA Developer',
        profileKey: 'default',
        expiresAt: Date.now() + 3600000
      }

      return { ok: true, account: currentAccount }
    })

    const mockGetSession = vi.fn().mockImplementation(async () => ({
      ok: true,
      account: currentAccount
    }))

    ;(window as any).aroDesktop = {
      aroAuth: {
        getSession: mockGetSession,
        login: mockLogin,
        logout: vi.fn(),
        listAccounts: vi.fn().mockResolvedValue({ ok: true, accounts: [] })
      }
    }

    render(<AroCloudGatewaySection />)

    expect(await screen.findByText('OLYQA Cloud')).toBeTruthy()
    expect(screen.getByText('Signed out of OLYQA Cloud')).toBeTruthy()

    // Trigger Sign In
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalled()
      expect(screen.getByText('OLYQA Developer')).toBeTruthy()
      expect(screen.getByText(/developer@aro.test/)).toBeTruthy()
      expect(screen.getByText('Sign out')).toBeTruthy()
    })
  })

  it('shows gateway status and usage when connected and supports sign out', async () => {
    const mockLogout = vi.fn().mockResolvedValue({ ok: true })

    ;(window as any).aroDesktop = {
      aroAuth: {
        getSession: vi.fn().mockResolvedValue({
          ok: true,
          account: {
            uid: 'uid_active',
            email: 'user@aro.test',
            displayName: 'Active User',
            profileKey: 'default',
            expiresAt: Date.now() + 3600000
          }
        }),
        login: vi.fn(),
        logout: mockLogout,
        listAccounts: vi.fn()
      },
      aroGateway: {
        ready: vi.fn().mockResolvedValue({ ok: true, status: 'ready', ai: true }),
        usage: vi.fn().mockResolvedValue({
          ok: true,
          usage: {
            day_utc: '2026-11-21',
            requests: { used: 12, limit: 1000 },
            ai: { used: 3, limit: 100 }
          }
        })
      }
    }

    render(<AroCloudGatewaySection gatewayUrl="https://aro-cloud.example.workers.dev" />)

    expect(await screen.findByText('Active User')).toBeTruthy()
    expect(screen.getByText(/user@aro.test/)).toBeTruthy()
    expect(screen.getAllByText('Connected')).toHaveLength(2)
    expect(screen.getByText('12 / 1000 requests today')).toBeTruthy()

    // Click Sign Out
    fireEvent.click(screen.getByText('Sign out'))

    await waitFor(() => {
      expect(mockLogout).toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeTruthy()
    })
  })

  it('signs in, reads the session and signs out for the profile the settings edit', async () => {
    $activeGatewayProfile.set('work')
    let currentAccount: any = null

    const mockLogin = vi.fn().mockImplementation(async (_config: unknown, profileKey: string) => {
      currentAccount = {
        uid: 'uid_work',
        email: 'work@aro.test',
        displayName: 'Work User',
        profileKey,
        expiresAt: Date.now() + 3600000
      }

      return { ok: true, account: currentAccount }
    })

    const mockGetSession = vi.fn().mockImplementation(async () => ({ ok: true, account: currentAccount }))

    const mockLogout = vi.fn().mockResolvedValue({ ok: true })

    ;(window as any).aroDesktop = {
      aroAuth: { getSession: mockGetSession, login: mockLogin, logout: mockLogout, listAccounts: vi.fn() }
    }

    render(<AroCloudGatewaySection />)

    fireEvent.click(await screen.findByRole('button', { name: 'Sign in with Google' }))
    expect(await screen.findByText('Work User')).toBeTruthy()
    fireEvent.click(screen.getByText('Sign out'))

    await waitFor(() => expect(mockLogout).toHaveBeenCalledWith('work'))
    expect(mockLogin).toHaveBeenCalledWith(undefined, 'work')
    expect(mockGetSession).toHaveBeenCalledWith('work')
    expect(mockGetSession).not.toHaveBeenCalledWith('default')
  })
})
