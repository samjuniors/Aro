import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { group } from '@/components/pane-shell/tree/model'
import { $layoutTree } from '@/components/pane-shell/tree/store'

import { AroTitlebar } from './AroTitlebar'

afterEach(() => {
  cleanup()
  $layoutTree.set(null)
})

const show = (path: string, active = 'workspace') => {
  $layoutTree.set(group(['workspace', 'session-tile:b'], { active }))

  render(
    <MemoryRouter initialEntries={[path]}>
      <AroTitlebar />
    </MemoryRouter>
  )

  return screen.queryByLabelText('Toggle side panel') !== null
}

it.each([
  ['a chat, whose header brings its own toggle', '/', 'workspace', false],
  ['another chat tab in front', '/', 'session-tile:b', true],
  ['a page beside the panel', '/artifacts', 'workspace', true]
])('keeps the side panel usable on %s', (_, path, active, ownToggle) => {
  expect(show(path, active)).toBe(ownToggle)
})
