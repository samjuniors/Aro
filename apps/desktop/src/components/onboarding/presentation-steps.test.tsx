import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PresentationSteps } from './presentation-steps'

const setMode = vi.fn()

vi.mock('@/themes/context', () => ({ useTheme: () => ({ mode: 'system', setMode }) }))

describe('PresentationSteps', () => {
  afterEach(() => {
    cleanup()
    setMode.mockClear()
  })

  it('walks purpose, detail, then appearance, applying the chosen mode before finishing', () => {
    const onComplete = vi.fn()

    render(<PresentationSteps onComplete={onComplete} />)

    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { pressed: false })[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByText('Step 2 of 3')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('radio')[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByText('Step 3 of 3')).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByRole('radio', { checked: true }).textContent).toContain('System')

    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))
    expect(setMode).toHaveBeenCalledWith('dark')
    expect(onComplete).not.toHaveBeenCalled()
  })
})
