import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { en } from '@/i18n/en'
import { $currentCwd } from '@/store/session'

import { $terminalInjection, $terminalTakeover, setTerminalTakeover } from './store'
import { TerminalSection } from './terminal-section'
import { registerTerminalClearer, setActiveTerminalId } from './terminal/buffer'
import { $activeTerminalId, $terminals, closeTerminal, createTerminal } from './terminal/terminals'

describe('TerminalSection', () => {
  beforeEach(() => {
    $terminals.set([])
    $activeTerminalId.set(null)
    setActiveTerminalId(null)
    setTerminalTakeover(false)
    $terminalInjection.set(null)
    $currentCwd.set('/workspace/aro')
  })

  afterEach(() => {
    cleanup()
    $terminals.set([])
    $activeTerminalId.set(null)
    setActiveTerminalId(null)
    setTerminalTakeover(false)
    $terminalInjection.set(null)
    $currentCwd.set('')
  })

  it('ensures a shell and mounts a slot without hijacking the bottom terminal pane', () => {
    render(<TerminalSection />)

    expect($terminals.get()).toHaveLength(1)
    expect($terminalTakeover.get()).toBe(false)
    expect(document.querySelector('[data-terminal-slot]')).not.toBeNull()
    // One shell: no second tab row under the panel's own.
    expect(screen.queryByRole('tab')).toBeNull()
  })

  it('clears the active terminal buffer directly without injecting a shell command', () => {
    render(<TerminalSection />)
    act(() => void createTerminal())

    const activeId = $activeTerminalId.get()!
    const clearer = vi.fn()
    setActiveTerminalId(activeId)
    const unregister = registerTerminalClearer(activeId, clearer)

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Clear terminal' }))

      expect(clearer).toHaveBeenCalledTimes(1)
      expect($terminalInjection.get()).toBeNull()
      expect($terminalTakeover.get()).toBe(false)
    } finally {
      unregister()
    }
  })

  it('supports creating, switching, and closing tabs and offers recovery after closing the last shell', () => {
    render(<TerminalSection />)

    const firstId = $activeTerminalId.get()!

    act(() => void createTerminal())
    expect($terminals.get()).toHaveLength(2)

    const secondId = $activeTerminalId.get()!
    expect(secondId).not.toBe(firstId)

    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(2)

    fireEvent.click(tabs[0])
    expect($activeTerminalId.get()).toBe(firstId)

    // Close both tabs to reach the empty state.
    const closeButtons = screen.getAllByRole('button', { name: /^Close / })
    fireEvent.click(closeButtons[0])
    expect($terminals.get()).toHaveLength(1)

    act(() => closeTerminal($activeTerminalId.get()!))
    expect($terminals.get()).toHaveLength(0)
    expect(document.querySelector('[data-terminal-slot]')).toBeNull()
    expect(screen.getByText('No active terminal')).toBeDefined()

    // Empty-state recovery button creates a fresh terminal and remounts the slot.
    const newButtons = screen.getAllByRole('button', { name: en.rightSidebar.terminalNew })
    fireEvent.click(newButtons[newButtons.length - 1])
    expect($terminals.get()).toHaveLength(1)
    expect(document.querySelector('[data-terminal-slot]')).not.toBeNull()
  })

  it('navigates tabs from one tab stop without replacing the persistent terminal slot', () => {
    render(<TerminalSection />)
    act(() => void createTerminal())
    fireEvent.click(screen.getByRole('button', { name: en.rightSidebar.terminalNew }))

    const tabs = screen.getAllByRole('tab')
    const slot = document.querySelector('[data-terminal-slot]')
    expect(tabs.filter(tab => tab.tabIndex === 0)).toHaveLength(1)
    tabs[2].focus()
    fireEvent.keyDown(tabs[2], { key: 'Home' })
    expect(document.activeElement).toBe(tabs[0])
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('[data-terminal-slot]')).toBe(slot)

    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabs[1])
    expect($activeTerminalId.get()).toBe($terminals.get()[1].id)
    const panel = screen.getByRole('tabpanel')
    expect(tabs[1].getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[1].id)
    expect(document.querySelector('[data-terminal-slot]')).toBe(slot)

    fireEvent.keyDown(tabs[1], { key: 'End' })
    expect(document.activeElement).toBe(tabs[2])
    expect(tabs.filter(tab => tab.tabIndex === 0)).toHaveLength(1)
  })
})
