import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { useWorkspaceFullscreen } from './use-workspace-fullscreen'

afterEach(cleanup)

function Workspace() {
  const [fullscreen, setFullscreen] = useState(false)
  const ref = useRef<HTMLElement>(null)
  useWorkspaceFullscreen(ref, fullscreen)

  return (
    <aside aria-label="Workspace" popover={fullscreen ? 'manual' : undefined} ref={ref}>
      <input aria-label="Tool draft" defaultValue="Unsaved work" />
      <button onClick={() => setFullscreen(value => !value)} type="button">
        {fullscreen ? 'Restore' : 'Expand'}
      </button>
    </aside>
  )
}

it('expands the existing tool into the native top layer without losing its draft', () => {
  const view = render(<Workspace />)
  const panel = screen.getByRole('complementary', { name: 'Workspace' })
  const showPopover = vi.fn()
  const hidePopover = vi.fn()
  Object.assign(panel, { showPopover, hidePopover })
  const draft = screen.getByRole('textbox', { name: 'Tool draft' }) as HTMLInputElement
  fireEvent.change(draft, { target: { value: 'Keep this draft' } })

  fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
  expect(showPopover).toHaveBeenCalledOnce()
  // jsdom has no native top layer; verify node identity at the mocked boundary.
  expect(screen.getByLabelText('Tool draft')).toBe(draft)
  fireEvent.click(screen.getByText('Restore'))
  expect(draft.value).toBe('Keep this draft')
  fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
  view.unmount()
  expect(hidePopover).toHaveBeenCalledOnce()
})
