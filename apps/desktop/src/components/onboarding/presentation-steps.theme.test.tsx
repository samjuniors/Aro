import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeProvider } from '@/themes'

import { PresentationSteps } from './presentation-steps'

describe('PresentationSteps appearance step (real theme context)', () => {
  afterEach(cleanup)

  it('applies the chosen mode to the document before the user finishes', () => {
    render(
      <ThemeProvider>
        <PresentationSteps onComplete={() => {}} />
      </ThemeProvider>
    )

    fireEvent.click(screen.getAllByRole('button', { pressed: false })[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getAllByRole('radio')[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))

    expect(screen.getByRole('radio', { name: /Dark/ }).getAttribute('aria-checked')).toBe('true')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    fireEvent.click(screen.getByRole('radio', { name: /Light/ }))

    expect(screen.getByRole('radio', { name: /Light/ }).getAttribute('aria-checked')).toBe('true')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})
