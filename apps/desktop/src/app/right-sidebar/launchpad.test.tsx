import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $newSideChatAction } from '@/components/pane-shell/tree/store'
import { formatCombo } from '@/lib/keybinds/combo'
import { $bindings } from '@/store/keybinds'

import { WorkspaceLaunchpad } from './launchpad'
import { $rightSidebarSection } from './store'

describe('WorkspaceLaunchpad', () => {
  afterEach(() => {
    cleanup()
    $newSideChatAction.set(null)
  })

  it('opens the tool a row names', () => {
    render(<WorkspaceLaunchpad />)
    fireEvent.click(screen.getByRole('button', { name: 'Terminal' }))

    expect($rightSidebarSection.get()).toBe('terminal')
  })

  it('shows the live shortcut of a row, never a fixed one', () => {
    const before = $bindings.get()
    $bindings.set({ ...before, 'view.showFiles': ['mod+shift+9'], 'view.showTerminal': [] })
    render(<WorkspaceLaunchpad />)

    expect(screen.getByRole('button', { name: 'Files' }).textContent).toContain(formatCombo('mod+shift+9'))
    expect(screen.getByRole('button', { name: 'Terminal' }).querySelector('kbd')).toBeNull()
    $bindings.set(before)
  })

  it('offers a side chat only while one can be started', () => {
    const sideChat = vi.fn()
    const { rerender } = render(<WorkspaceLaunchpad />)
    expect(screen.queryByRole('button', { name: 'Side Chat' })).toBeNull()

    $newSideChatAction.set(sideChat)
    rerender(<WorkspaceLaunchpad />)
    fireEvent.click(screen.getByRole('button', { name: 'Side Chat' }))
    expect(sideChat).toHaveBeenCalledOnce()
  })

  it('keeps the rest one menu away', async () => {
    render(<WorkspaceLaunchpad />)
    fireEvent.keyDown(screen.getByRole('button', { name: 'More tools' }), { key: 'Enter' })

    expect(await screen.findByRole('menuitem', { name: 'Git History' })).toBeTruthy()
  })
})
