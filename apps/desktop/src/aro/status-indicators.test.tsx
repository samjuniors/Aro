import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { AgentPhaseGlyph, TaskStatusDot } from './status-indicators'

afterEach(cleanup)

describe('TaskStatusDot', () => {
  it('names its state for hover and screen readers', () => {
    render(<TaskStatusDot label="Pull request merged" tone="pr-merged" />)

    const dot = screen.getByRole('img', { name: 'Pull request merged' })
    expect(dot.getAttribute('data-tone')).toBe('pr-merged')
    expect(dot.getAttribute('title')).toBe('Pull request merged')
  })

  it('stays out of the accessibility tree without a label', () => {
    const { container } = render(<TaskStatusDot tone="idle" />)

    expect(container.querySelector('.aro-status-dot')?.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('AgentPhaseGlyph', () => {
  it('draws three dots for the phase and is decorative', () => {
    const { container } = render(<AgentPhaseGlyph phase="running" />)

    const glyph = container.querySelector('[data-slot="aro-phase-glyph"]')
    expect(glyph?.getAttribute('data-phase')).toBe('running')
    expect(glyph?.getAttribute('aria-hidden')).toBe('true')
    expect(glyph?.querySelectorAll('i').length).toBe(3)
  })
})
