import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { registry } from '@/contrib/registry'
import { $fileBrowserOpen } from '@/store/layout'
import { $paneStates } from '@/store/panes'

import { group, split } from '../model'
import { $hiddenTreePanes, $layoutTree } from '../store'

import { TreeSplit } from './tree-split'

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const disposers: (() => void)[] = []

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', TestResizeObserver)
  vi.stubGlobal('CSS', { ...globalThis.CSS, escape: (value: string) => value })
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    cb(0)

    return null as unknown as number
  })
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => undefined
  Element.prototype.releasePointerCapture ??= () => undefined
})

beforeEach(() => {
  window.localStorage.clear()
  $hiddenTreePanes.set(new Set())
  $paneStates.set({})
  $fileBrowserOpen.set(true)

  disposers.push(
    registry.register({
      area: 'panes',
      data: { placement: 'main' },
      id: 'workspace',
      render: () => null,
      title: 'Chat'
    }),
    registry.register({
      area: 'panes',
      data: { placement: 'right', width: '520px', minWidth: '160px' },
      id: 'files',
      render: () => null,
      title: 'Files'
    })
  )
})

afterEach(() => {
  cleanup()
  $layoutTree.set(null)
  $paneStates.set({})
  $fileBrowserOpen.set(false)
  disposers.splice(0).forEach(dispose => dispose())
})

function rect(width: number): DOMRect {
  return {
    bottom: 600,
    height: 600,
    left: 0,
    right: width,
    toJSON: () => ({}),
    top: 0,
    width,
    x: 0,
    y: 0
  } as DOMRect
}

function setWidth(element: HTMLElement, width: number) {
  Object.defineProperty(element, 'getBoundingClientRect', { configurable: true, value: () => rect(width) })
}

describe('TreeSplit Snap-to-Close', () => {
  it('adds will-snap indicator when dragging workspace panel <= 240px and closes on release', () => {
    const tree = split(
      'row',
      [
        group(['workspace'], { id: 'grp-main' }),
        group(['files'], { id: 'grp-files' })
      ],
      [1, 1],
      'spl-root'
    )

    $layoutTree.set(tree)

    render(<TreeSplit node={tree} root rootRow />)

    const container = document.querySelector<HTMLElement>('[data-tree-split="spl-root"]')!
    const [workspaceWrapper, filesWrapper] = [...container.children] as HTMLElement[]
    const workspaceEl = document.querySelector<HTMLElement>('[data-tree-group="grp-main"]')!
    const filesEl = document.querySelector<HTMLElement>('[data-tree-group="grp-files"]')!

    setWidth(container, 1520)
    setWidth(workspaceWrapper, 1000)
    setWidth(workspaceEl, 1000)
    setWidth(filesWrapper, 520)
    setWidth(filesEl, 520)

    const sash = filesWrapper.querySelector('[role="separator"]')!
    expect(sash).toBeDefined()

    // Start dragging: pointer at x=1000, initial files size = 520px
    fireEvent.pointerDown(sash, { button: 0, clientX: 1000, pointerId: 1, pointerType: 'mouse' })

    // Move right by 100px: new files size = 420px (above 240px threshold)
    fireEvent.pointerMove(window, { clientX: 1100, pointerId: 1, pointerType: 'mouse' })
    expect(sash.classList.contains('will-snap')).toBe(false)

    // Move right by 300px: shift = +300px, files size becomes 220px (<= 240px threshold)
    fireEvent.pointerMove(window, { clientX: 1300, pointerId: 1, pointerType: 'mouse' })
    expect(sash.classList.contains('will-snap')).toBe(true)

    // Release mouse while in snap zone: closes workspace panel and restores comfortable size
    fireEvent.pointerUp(window, { clientX: 1300, pointerId: 1, pointerType: 'mouse' })

    expect($fileBrowserOpen.get()).toBe(false)
    expect($paneStates.get().files?.widthOverride).toBe(520)
  })
})
