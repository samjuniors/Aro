// @vitest-environment jsdom
 
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AroDeveloperSettings } from './AroDeveloperSettings'
import { $aroFeatures, DEFAULT_ARO_FLAGS, resetAroFeatures, setAroFeature } from './flags'
import { ARO_DOCTOR_ROUTE } from './register'

const navigate = vi.fn()
vi.mock('react-router', () => ({ useNavigate: () => navigate }))

beforeEach(() => {
  localStorage.clear()
  resetAroFeatures()
  navigate.mockReset()
})
afterEach(() => {
  cleanup()
  resetAroFeatures()
})

describe('OLYQA Developer Settings', () => {
  it('offers the experiments only to someone who changed one, so it can be changed back', () => {
    render(<AroDeveloperSettings />)
    expect(screen.queryByText('Experimental OLYQA capabilities')).toBeNull()
    cleanup()

    setAroFeature('reviewHunks', false)
    render(<AroDeveloperSettings />)

    const experiment = screen.getByText('Experimental OLYQA capabilities')
    const details = experiment.closest('details')
    expect(details?.hasAttribute('open')).toBe(false)
    fireEvent.click(experiment)
    expect(details?.hasAttribute('open')).toBe(true)

    const button = screen.getByRole('button', { name: 'Toggle Diff-First Visual Review' })
    fireEvent.click(button)
    expect($aroFeatures.get().reviewHunks).toBe(DEFAULT_ARO_FLAGS.reviewHunks)
    expect(localStorage.getItem('aro.features')).toContain('"reviewHunks":true')
  })

  it('keeps the OLYQA Doctor shortcut functional', () => {
    render(<AroDeveloperSettings />)
    fireEvent.click(screen.getByText('OLYQA tools and diagnostics'))

    for (const [label, route] of [
      ['OLYQA Doctor', ARO_DOCTOR_ROUTE]
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(label) }))
      expect(navigate).toHaveBeenLastCalledWith(route)
    }
  })
})
