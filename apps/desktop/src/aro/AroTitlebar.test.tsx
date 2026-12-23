import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { $titlebarPanelWidth } from '@/app/shell/titlebar-slots'
import { group } from '@/components/pane-shell/tree/model'
import { $layoutTree } from '@/components/pane-shell/tree/store'

import { AroTitlebar } from './AroTitlebar'

afterEach(() => {
  cleanup()
  $titlebarPanelWidth.set(0)
  $layoutTree.set(null)
})

const show = (path: string, active = 'workspace') => {
  $titlebarPanelWidth.set(500)
  $layoutTree.set(group(['workspace', 'session-tile:b'], { active }))

  const { container } = render(
    <MemoryRouter initialEntries={[path]}>
      <AroTitlebar />
    </MemoryRouter>
  )

  return {
    tabsShown: !container.querySelector<HTMLElement>('.aro-titlebar-panel')!.hidden,
    ownToggle: screen.queryByLabelText('Toggle side panel') !== null
  }
}

it.each([
  ['a chat, whose header brings its own toggle', '/', 'workspace', { ownToggle: false, tabsShown: true }],
  ['another chat tab in front', '/', 'session-tile:b', { ownToggle: true, tabsShown: true }],
  ['a page beside the panel', '/artifacts', 'workspace', { ownToggle: true, tabsShown: true }]
])('keeps the side panel usable on %s', (_, path, active, expected) => {
  expect(show(path, active)).toEqual(expected)
})

it('hides the panel tabs while an overlay covers the panel', () => {
  expect(show('/settings').tabsShown).toBe(false)
})
