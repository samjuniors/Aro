// @vitest-environment jsdom
 
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { AroWorkspaceGitSettings } from './AroWorkspaceGitSettings'
import { MERGE_STRATEGY_KEY } from './design-axes'

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

describe('OLYQA Workspace Git Settings', () => {
  it('saves the picked merge strategy on this computer', () => {
    render(<AroWorkspaceGitSettings />)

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
    expect(screen.getByRole('button', { name: 'squash' }).getAttribute('aria-pressed')).toBe('true')
  })
})
