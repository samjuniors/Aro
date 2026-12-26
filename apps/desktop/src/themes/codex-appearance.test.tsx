import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { $connection } from '@/store/session'

import { __resetThemeBatch, flushThemeAttributes, ThemeProvider, useTheme } from './context'

afterEach(() => {
  cleanup()
  __resetThemeBatch()
  localStorage.clear()
  $connection.set(null)
  delete window.document.documentElement.dataset.aroUi
  delete window.document.documentElement.dataset.aroShell
  vi.restoreAllMocks()
})

it('preserves saved legacy and profile skins when OLYQA has no palette preference', () => {
  window.document.documentElement.dataset.aroUi = 'true'
  localStorage.setItem('hermes-desktop-theme-v2', 'ember')
  localStorage.setItem('hermes-desktop-profile-themes-v1', JSON.stringify({ research: 'catppuccin' }))
  let theme!: ReturnType<typeof useTheme>

  function Consumer() {
    theme = useTheme()

    return null
  }

  render(
    <ThemeProvider>
      <Consumer />
    </ThemeProvider>
  )
  expect(theme.themeName).toBe('ember')
  act(() => {
    $connection.set({ profile: 'research', mode: 'local' } as never)
  })
  expect(theme.themeName).toBe('catppuccin')
  act(() => {
    $connection.set({ profile: 'default', mode: 'local' } as never)
  })
  expect(theme.themeName).toBe('ember')
})

it('uses Signature for a fresh OLYQA preference while retaining an explicit OLYQA palette', () => {
  window.document.documentElement.dataset.aroUi = 'true'
  let theme!: ReturnType<typeof useTheme>

  function Consumer() {
    theme = useTheme()

    return null
  }

  render(
    <ThemeProvider>
      <Consumer />
    </ThemeProvider>
  )
  expect(theme.themeName).toBe('codex')
  act(() => {
    theme.setTheme('ember')
  })
  expect(theme.themeName).toBe('ember')
})

it('keeps Codex mode, native caption contrast and boot appearance together through dark/light/dark', () => {
  const root = window.document.documentElement
  root.dataset.aroUi = 'true'
  localStorage.setItem('aro.theme', 'codex')
  const caption = vi.fn()
  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    () =>
      ({
        getPropertyValue: () => (root.dataset.hermesMode === 'light' ? '#f8f8f8' : '#1e1e1e')
      }) as unknown as CSSStyleDeclaration
  )
  const previous = window.hermesDesktop
  Object.defineProperty(window, 'hermesDesktop', {
    configurable: true,
    value: { ...previous, setTitleBarTheme: caption }
  })
  let theme!: ReturnType<typeof useTheme>

  function Consumer() {
    theme = useTheme()

    return null
  }

  try {
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>
    )

    for (const mode of ['dark', 'light', 'dark'] as const) {
      act(() => {
        theme.setMode(mode)
        flushThemeAttributes()
      })
      expect(root.dataset.theme).toBe('codex')
      expect(root.dataset.aroShell).toBe('codex')
      expect(root.dataset.hermesMode).toBe(mode)
      expect(root.classList.contains('dark')).toBe(mode === 'dark')
      expect(root.style.colorScheme).toBe(mode)
      expect(localStorage.getItem('hermes-boot-color-scheme')).toBe(mode)
      expect(caption.mock.lastCall?.[0].background).toBe(mode === 'light' ? '#f8f8f8' : '#1e1e1e')
      expect(theme.renderedMode).toBe(mode)
    }
  } finally {
    Object.defineProperty(window, 'hermesDesktop', { configurable: true, value: previous })
  }
})
