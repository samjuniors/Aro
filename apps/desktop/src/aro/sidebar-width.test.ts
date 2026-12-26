import { afterEach, expect, it, vi } from 'vitest'

import { group } from '@/components/pane-shell/tree/model'
import { $layoutTree } from '@/components/pane-shell/tree/store'

import { publishSidebarWidth } from './sidebar-width'

afterEach(() => {
  vi.unstubAllGlobals()
  $layoutTree.set(null)
})

it('publishes the width on the side the sidebar stands on, also after a swap', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private run: () => void) {}
      observe() {
        this.run()
      }
      disconnect() {}
    }
  )
  const node = document.createElement('aside')
  let left = 0
  Object.defineProperty(node, 'offsetWidth', { value: 288 })
  node.getBoundingClientRect = () => new DOMRect(left, 44, 288, 600)

  const widths = () =>
    ['--aro-sidebar-live-width', '--aro-sidebar-live-right'].map(name =>
      document.documentElement.style.getPropertyValue(name)
    )

  const stop = publishSidebarWidth(node)
  expect(widths()).toEqual(['288px', '0px'])

  left = window.innerWidth - 288
  $layoutTree.set(group(['sessions']))
  await vi.waitFor(() => expect(widths()).toEqual(['0px', '288px']))

  stop?.()
  expect(widths()).toEqual(['', ''])
})
