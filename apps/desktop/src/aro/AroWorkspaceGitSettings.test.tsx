// @vitest-environment jsdom
/* eslint-disable no-restricted-globals */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { AroWorkspaceGitSettings } from './AroWorkspaceGitSettings'
import { MERGE_STRATEGY_KEY } from './design-axes'

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

describe('OLYQA Workspace Git Settings', () => {
  it('keeps Git preferences discoverable in a collapsed, scoped disclosure', () => {
    render(<AroWorkspaceGitSettings />)

    expect(screen.getByText('Git integration preferences')).toBeTruthy()
    const summary = screen.getByText('Git integration preferences')
    expect(summary.closest('details')?.hasAttribute('open')).toBe(false)

    fireEvent.click(summary)
    const chooser = screen.getByRole('group', { name: 'Preferred Git merge strategy' })
    expect(chooser).toBeTruthy()
    expect(chooser.closest('details')?.hasAttribute('open')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'rebase' }))

    expect(localStorage.getItem(MERGE_STRATEGY_KEY)).toBe('rebase')
    expect(screen.getByRole('button', { name: 'rebase' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('honors a preference updated by another window', () => {
    render(<AroWorkspaceGitSettings />)
    act(() => {
      localStorage.setItem(MERGE_STRATEGY_KEY, 'squash')
      window.dispatchEvent(new StorageEvent('storage'))
    })
    fireEvent.click(screen.getByText('Git integration preferences'))
    expect(screen.getByRole('button', { name: 'squash' }).getAttribute('aria-pressed')).toBe('true')
  })
})
