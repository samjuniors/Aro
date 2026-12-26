import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { PageSearchShell } from './page-search-shell'

afterEach(() => {
  cleanup()
  delete window.document.documentElement.dataset.aroUi
})

it('gives a route page the work surface while keeping the existing workspace and embedded forms mounted', () => {
  window.document.documentElement.dataset.aroUi = 'true'
  const onSearchChange = vi.fn()

  function Fixture({ routeOpen }: { routeOpen: boolean }) {
    return (
      <>
        <input aria-label="Tool draft" defaultValue="Unsaved tool work" />
        <PageSearchShell onSearchChange={() => {}} searchPlaceholder="Embedded search" searchValue="">
          <input aria-label="Embedded draft" defaultValue="Embedded form" />
        </PageSearchShell>
        {routeOpen && (
          <PageSearchShell fullWindow onSearchChange={onSearchChange} searchPlaceholder="Route search" searchValue="">
            <button type="button">Existing capability action</button>
          </PageSearchShell>
        )}
      </>
    )
  }

  const view = render(<Fixture routeOpen={false} />)
  const tool = screen.getByLabelText('Tool draft')
  const embedded = screen.getByLabelText('Embedded draft')
  view.rerender(<Fixture routeOpen />)
  const action = screen.getByRole('button', { name: 'Existing capability action' })
  expect(view.container.contains(action)).toBe(false)
  expect(view.container.contains(embedded)).toBe(true)
  fireEvent.change(screen.getByPlaceholderText('Route search'), { target: { value: 'find' } })
  expect(onSearchChange).toHaveBeenCalledWith('find')
  view.rerender(<Fixture routeOpen={false} />)
  expect(screen.getByLabelText('Tool draft')).toBe(tool)
  expect(screen.getByLabelText('Embedded draft')).toBe(embedded)
  expect(screen.queryByRole('button', { name: 'Existing capability action' })).toBeNull()
})
