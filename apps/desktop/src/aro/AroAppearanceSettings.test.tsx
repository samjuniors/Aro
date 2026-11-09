// @vitest-environment jsdom
/* eslint-disable no-restricted-globals */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APPEARANCE_AREAS } from '@/app/settings/appearance-contrib'
import { registry } from '@/contrib/registry'

import { AroAppearanceSettings } from './AroAppearanceSettings'
import {
  DESIGN_AXIS_KEYS,
  applyDesignAxes,
  MERGE_STRATEGY_KEY
} from './design-axes'
import {
  ARO_AGENTS_ROUTE,
  ARO_DOCTOR_ROUTE,
  ARO_RULES_ROUTE
} from './register'

const mockNavigate = vi.fn()

vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate
}))

describe('AroAppearanceSettings', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-design')
    document.documentElement.removeAttribute('data-density')
    document.documentElement.removeAttribute('data-motion')
    mockNavigate.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders design profiles, density, motion, and surface quick links', () => {
    render(<AroAppearanceSettings />)

    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeTruthy()
    expect(screen.getByText('Aro')).toBeTruthy()

    for (const retired of ['Aro Standard', 'Claude Code Desktop', 'Editorial Reference', 'Cursor 2.x Lineage']) {
      expect(screen.queryByText(retired)).toBeNull()
    }
    expect(screen.queryByRole('button', { name: 'Codex Desktop' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Obsidian' })).toBeNull()

    // Density
    expect(screen.getByText('Layout Density')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'comfortable' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'compact' })).toBeTruthy()

    // Motion
    expect(screen.getByText('Animation Motion')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'system' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'reduced' })).toBeTruthy()

    // Voice presentation now lives with Petdex in the single Companion page.
    expect(screen.queryByText('Voice Assistant Orb')).toBeNull()
    expect(screen.getByText('Preferred Git Merge Strategy')).toBeTruthy()

    // Surface links
    expect(screen.getByText('Global Rules')).toBeTruthy()
    expect(screen.getByText('Agent Adapters')).toBeTruthy()
    expect(screen.getByText('Aro Doctor')).toBeTruthy()
  })

  it('controls layout density and persists conductor.density', () => {
    render(<AroAppearanceSettings />)

    const compactBtn = screen.getByRole('button', { name: 'compact' })
    act(() => {
      fireEvent.click(compactBtn)
    })

    expect(window.localStorage.getItem(DESIGN_AXIS_KEYS.density)).toBe('compact')
    expect(document.documentElement.dataset.density).toBe('compact')

    const comfortableBtn = screen.getByRole('button', { name: 'comfortable' })
    act(() => {
      fireEvent.click(comfortableBtn)
    })

    expect(window.localStorage.getItem(DESIGN_AXIS_KEYS.density)).toBe('comfortable')
    expect(document.documentElement.dataset.density).toBe('comfortable')
  })

  it('controls animation motion and persists conductor.motion', () => {
    render(<AroAppearanceSettings />)

    const reducedBtn = screen.getByRole('button', { name: 'reduced' })
    act(() => {
      fireEvent.click(reducedBtn)
    })

    expect(window.localStorage.getItem(DESIGN_AXIS_KEYS.motion)).toBe('reduced')
    expect(document.documentElement.dataset.motion).toBe('reduced')
  })

  it('toggles ambient space layer setting and persists conductor.ambient.stars', () => {
    const starsListener = vi.fn()
    window.addEventListener('conductor:ambient:stars', starsListener)

    render(<AroAppearanceSettings />)

    const toggle = screen.getByRole('checkbox', { name: 'Ambient Space Layer' })
    expect((toggle as HTMLInputElement).checked).toBe(true)

    act(() => {
      fireEvent.click(toggle)
    })

    expect(window.localStorage.getItem('conductor.ambient.stars')).toBe('false')
    expect(starsListener).toHaveBeenCalled()

    window.removeEventListener('conductor:ambient:stars', starsListener)
  })

  it('persists git merge strategy preference', () => {
    render(<AroAppearanceSettings />)

    const rebaseBtn = screen.getByRole('button', { name: 'rebase' })
    act(() => {
      fireEvent.click(rebaseBtn)
    })

    expect(window.localStorage.getItem(MERGE_STRATEGY_KEY)).toBe('rebase')
  })

  it('does not duplicate the canonical Theme page or overwrite the chosen theme', () => {
    localStorage.setItem('conductor.design', 'editorial')
    localStorage.setItem('aro.theme', 'nord')
    applyDesignAxes()

    render(<AroAppearanceSettings />)
    expect(document.documentElement.dataset.design).toBe('codex')
    expect(screen.queryByRole('button', { name: 'Nord' })).toBeNull()
    expect(localStorage.getItem('aro.theme')).toBe('nord')
    expect(screen.queryByLabelText(/Auto-sync theme/i)).toBeNull()
  })

  it('navigates to Aro local surfaces when clicked', () => {
    render(<AroAppearanceSettings />)

    const rulesBtn = screen.getByRole('button', { name: /Global Rules/i })
    act(() => {
      fireEvent.click(rulesBtn)
    })
    expect(mockNavigate).toHaveBeenCalledWith(ARO_RULES_ROUTE)

    const agentsBtn = screen.getByRole('button', { name: /Agent Adapters/i })
    act(() => {
      fireEvent.click(agentsBtn)
    })
    expect(mockNavigate).toHaveBeenCalledWith(ARO_AGENTS_ROUTE)

    const doctorBtn = screen.getByRole('button', { name: /Aro Doctor/i })
    act(() => {
      fireEvent.click(doctorBtn)
    })
    expect(mockNavigate).toHaveBeenCalledWith(ARO_DOCTOR_ROUTE)
  })

  it('is registered in APPEARANCE_AREAS.extra registry', () => {
    const contributions = registry.getArea(APPEARANCE_AREAS.extra)
    const aroEntry = contributions.find(c => c.id === 'aro-appearance-settings')
    expect(aroEntry).toBeDefined()
    expect(aroEntry?.render).toBeDefined()
  })
})
