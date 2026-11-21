import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AroCloudGatewaySection } from './aro-cloud-gateway-section'

describe('AroCloudGatewaySection', () => {
  afterEach(() => {
    cleanup()
    delete (window as any).aroDesktop
  })

  it('renders Google sign-in button when signed out and signs in successfully', async () => {
    let currentAccount: any = null
    const mockLogin = vi.fn().mockImplementation(async () => {
      currentAccount = {
        uid: 'test_uid_123',
        email: 'developer@aro.test',
        displayName: 'Aro Developer',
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

    expect(await screen.findByText('Aro Cloud Gateway')).toBeTruthy()
    expect(screen.getByText('Google Sign-In')).toBeTruthy()
    expect(screen.getByText('Sign In with Google')).toBeTruthy()

    // Trigger Sign In
    fireEvent.click(screen.getByText('Sign In with Google'))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalled()
      expect(screen.getByText('Aro Developer')).toBeTruthy()
      expect(screen.getByText(/developer@aro.test/)).toBeTruthy()
      expect(screen.getByText('Sign Out')).toBeTruthy()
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
    expect(screen.getByText('Worker Ready')).toBeTruthy()
    expect(screen.getByText('12 / 1000 requests today')).toBeTruthy()

    // Click Sign Out
    fireEvent.click(screen.getByText('Sign Out'))

    await waitFor(() => {
      expect(mockLogout).toHaveBeenCalled()
      expect(screen.getByText('Sign In with Google')).toBeTruthy()
    })
  })
})
