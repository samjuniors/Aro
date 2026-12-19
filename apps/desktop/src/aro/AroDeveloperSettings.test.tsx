// @vitest-environment jsdom
/* eslint-disable no-restricted-globals */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AroDeveloperSettings } from './AroDeveloperSettings'
import { $aroFeatures, DEFAULT_ARO_FLAGS, resetAroFeatures } from './flags'
import { ARO_AGENTS_ROUTE, ARO_DOCTOR_ROUTE, ARO_RULES_ROUTE } from './register'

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
  it('hides specialist controls in expandable Advanced disclosures', () => {
    render(<AroDeveloperSettings />)

    const experiment = screen.getByText('Experimental OLYQA capabilities')
    const details = experiment.closest('details')
    expect(details?.hasAttribute('open')).toBe(false)
    fireEvent.click(experiment)
    expect(details?.hasAttribute('open')).toBe(true)

    const button = screen.getByRole('button', { name: 'Toggle Diff-First Visual Review' })
    fireEvent.click(button)
    expect($aroFeatures.get().reviewHunks).toBe(!DEFAULT_ARO_FLAGS.reviewHunks)
    expect(localStorage.getItem('aro.features')).toContain('"reviewHunks":false')
  })

  it('keeps existing OLYQA Rules, Agents and Doctor shortcuts functional', () => {
    render(<AroDeveloperSettings />)
    fireEvent.click(screen.getByText('OLYQA tools and diagnostics'))

    for (const [label, route] of [
      ['Global Rules', ARO_RULES_ROUTE],
      ['Agent Adapters', ARO_AGENTS_ROUTE],
      ['OLYQA Doctor', ARO_DOCTOR_ROUTE]
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(label) }))
      expect(navigate).toHaveBeenLastCalledWith(route)
    }
  })
})
