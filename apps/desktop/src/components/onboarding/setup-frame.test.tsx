import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeProvider } from '@/themes'

import { SetupFrame } from './setup-frame'

afterEach(() => {
  cleanup()
})

describe('SetupFrame', () => {
  it('has no appearance toggle: the mode is chosen in the presentation steps', () => {
    render(
      <ThemeProvider>
        <SetupFrame stage="provider" title="Welcome">
          <div>Content</div>
        </SetupFrame>
      </ThemeProvider>
    )

    expect(screen.getByText('Content')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Dark' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Light' })).toBeNull()
  })
})
