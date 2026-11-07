import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider, useTheme } from '@/themes'
import { SetupFrame } from './setup-frame'

afterEach(() => {
  cleanup()
})

function TestWrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}

describe('SetupFrame appearance toggle', () => {
  it('renders mode options and allows switching theme mode', () => {
    render(
      <TestWrapper>
        <SetupFrame stage="provider" title="Welcome">
          <div>Content</div>
        </SetupFrame>
      </TestWrapper>
    )

    const systemBtn = screen.getByRole('button', { name: 'System' })
    const lightBtn = screen.getByRole('button', { name: 'Light' })
    const darkBtn = screen.getByRole('button', { name: 'Dark' })

    expect(systemBtn).toBeTruthy()
    expect(lightBtn).toBeTruthy()
    expect(darkBtn).toBeTruthy()

    // Clicking Dark activates dark mode
    fireEvent.click(darkBtn)
    expect(darkBtn.getAttribute('aria-pressed')).toBe('true')
    expect(lightBtn.getAttribute('aria-pressed')).toBe('false')

    // Clicking Light activates light mode
    fireEvent.click(lightBtn)
    expect(lightBtn.getAttribute('aria-pressed')).toBe('true')
    expect(darkBtn.getAttribute('aria-pressed')).toBe('false')
  })
})

