import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as systemApi from '@/api/system'
import { $currentCwd, $gatewayState } from '@/store/session'

import { AroDoctorPage } from './OnboardingDoctorView'

describe('AroDoctorPage', () => {
  beforeEach(() => {
    $gatewayState.set('open')
    $currentCwd.set('/home/user/my-project')
    vi.restoreAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows quick checks with honest states', async () => {
    render(<AroDoctorPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Diagnostics' })).toBeDefined()

    await waitFor(() => expect(screen.getByTestId('doctor-check-runtime')).toBeDefined())

    expect(screen.getByTestId('doctor-check-runtime').textContent).toContain('OK')
    expect(screen.getByTestId('doctor-check-providers').textContent).toContain('Not checked')
    expect(screen.getByTestId('doctor-check-workspace').textContent).toContain('/home/user/my-project')
  })

  it('flags a disconnected engine and disables the full check', async () => {
    $gatewayState.set('closed')
    render(<AroDoctorPage />)

    await waitFor(() => expect(screen.getByTestId('doctor-check-runtime').textContent).toContain('Needs attention'))
    expect((screen.getByRole('button', { name: 'Run full check' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('OLYQA needs to be connected to run the full check.')).toBeDefined()
  })

  it('runs the backend doctor and polls its output until it finishes', async () => {
    vi.spyOn(systemApi, 'runDoctor').mockResolvedValueOnce({ name: 'doctor', ok: true, pid: 1 })

    const status = vi
      .spyOn(systemApi, 'getActionStatus')
      .mockResolvedValueOnce({ name: 'doctor', lines: ['Python 3.12 OK'], running: true, exit_code: null, pid: 1 })
      .mockResolvedValueOnce({
        name: 'doctor',
        lines: ['Python 3.12 OK', 'Tools OK'],
        running: false,
        exit_code: 0,
        pid: 1
      })

    render(<AroDoctorPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Run full check' }))

    await waitFor(() => expect(screen.getByText('Finished')).toBeDefined(), { timeout: 3000 })
    expect(status).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText('Check output', { selector: 'pre' }).textContent).toContain('Tools OK')
  })

  it('shows a plain message when the full check cannot start', async () => {
    vi.spyOn(systemApi, 'runDoctor').mockRejectedValueOnce(new Error('boom'))

    render(<AroDoctorPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Run full check' }))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain("couldn't start: boom"))
  })
})
