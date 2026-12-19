// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AroWisp } from './aro-wisp'

describe('OLYQA Wisp original Companion shape', () => {
  it('renders a single status-driven vector without controls or audio side effects', () => {
    render(<AroWisp size={46} state="listening" />)
    const wisp = screen.getByTestId('aro-wisp')

    expect(wisp.tagName.toLowerCase()).toBe('svg')
    expect(wisp.getAttribute('width')).toBe('46')
    expect(wisp.getAttribute('height')).toBe('46')
    expect(wisp.getAttribute('data-state')).toBe('listening')
    expect(wisp.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps small Settings previews still even when the full Companion animates', () => {
    render(<AroWisp animated={false} state="idle" />)
    expect(screen.getByTestId('aro-wisp').classList.contains('aro-wisp--still')).toBe(true)
  })

  it('does not share a paint ID between simultaneous mini and hero views', () => {
    render(
      <>
        <AroWisp size={46} state="idle" />
        <AroWisp size={118} state="speaking" />
      </>
    )
    const wisps = screen.getAllByTestId('aro-wisp')
    const gradients = wisps.map(wisp => wisp.querySelector('linearGradient')?.getAttribute('id'))

    expect(gradients[0]).toBeTruthy()
    expect(gradients[1]).toBeTruthy()
    expect(gradients[0]).not.toBe(gradients[1])
  })

  it('supports the completed and error visual states without introducing another widget', () => {
    const { rerender } = render(<AroWisp state="completed" />)
    expect(screen.getByTestId('aro-wisp').classList.contains('aro-wisp--completed')).toBe(true)

    rerender(<AroWisp state="error" />)
    expect(screen.getByTestId('aro-wisp').classList.contains('aro-wisp--error')).toBe(true)
  })
})
