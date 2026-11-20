// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $codeFontFamily } from '@/themes/code-font'

import { CodeFontSetting } from './code-font-setting'

vi.mock('@/i18n', () => ({
  useI18n: () => ({
    t: {
      settings: {
        appearance: {
          codeFontDesc: 'Choose an installed font for code.',
          codeFontPlaceholder: 'JetBrains Mono or a CSS font stack',
          codeFontPreview: 'Code preview',
          codeFontReset: 'Use default',
          codeFontTitle: 'Code Font'
        },
        config: {
          showOptions: 'Show options'
        }
      }
    }
  })
}))

describe('CodeFontSetting', () => {
  beforeEach(() => {
    $codeFontFamily.set('')
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('renders and allows changing the code font', () => {
    render(<CodeFontSetting />)
    const input = screen.getByRole('combobox', { name: 'Code Font' })

    fireEvent.change(input, { target: { value: 'Fira Code' } })

    expect($codeFontFamily.get()).toBe('Fira Code')
    expect((screen.getByLabelText('Code preview') as HTMLElement).style.fontFamily).toContain('Fira Code')
  })

  it('resets to default font when reset button is clicked', () => {
    $codeFontFamily.set('Fira Code')
    render(<CodeFontSetting />)

    const resetButton = screen.getByRole('button', { name: 'Use default' })
    fireEvent.click(resetButton)

    expect($codeFontFamily.get()).toBe('')
    expect((screen.getByLabelText('Code preview') as HTMLElement).style.fontFamily).toContain('JetBrains Mono')
  })
})
