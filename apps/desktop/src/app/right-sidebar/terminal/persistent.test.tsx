import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { hiddenPaneProps, PANE_HIDDEN_ATTR } from '@/components/pane-shell/pane-visibility'
import { $paneStates } from '@/store/panes'
import { reactRoot } from '@/test/react-root'

import { installWindowStateBridge, setDocumentHidden, type WindowStateBridge } from '../../../test/window-state'
import { $terminalTakeover } from '../store'

import { PersistentTerminal, TerminalSlot } from './persistent'

import { ensureTerminal, redrawAllTerminals } from './terminals'

vi.mock('../store', async () => ({
  $terminalTakeover: (await import('nanostores')).atom(false)
}))

vi.mock('./terminals', () => ({
  ensureTerminal: vi.fn(),
  redrawAllTerminals: vi.fn()
}))

vi.mock('./workspace', () => ({
  TerminalWorkspace: () => <div data-testid="terminal-workspace" />
}))

let resizeObserverCallback: ResizeObserverCallback | null = null
let mutationObserverCallback: MutationCallback | null = null
let mutationObserveCalls: Array<{ options?: MutationObserverInit; target: Node }> = []
const mount = reactRoot()
let windowState: WindowStateBridge

function rect(top: number, left: number, width: number, height: number): DOMRect {
  return {
    bottom: top + height,
    height,
    left,
    right: left + width,
    top,
    width,
    x: left,
    y: top,
    toJSON: () => ({})
  } as DOMRect
}

function installRaf() {
  let nextId = 1
  const frames = new Map<number, FrameRequestCallback>()

  const request = vi.fn((callback: FrameRequestCallback) => {
    const id = nextId++
    frames.set(id, callback)

    return id
  })

  const cancel = vi.fn((id: number) => {
    frames.delete(id)
  })

  Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: request })
  Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: cancel })

  return {
    cancel,
    pending: () => frames.size,
    request,
    runNext: () => {
      const next = frames.entries().next().value

      if (!next) {
        throw new Error('No pending RAF')
      }

      const [id, callback] = next
      frames.delete(id)
      callback(0)
    }
  }
}

function Harness() {
  return (
    <>
      <TerminalSlot className="slot" />
      <PersistentTerminal onAddSelectionToChat={() => undefined} />
    </>
  )
}

function HiddenPaneHarness({ hidden }: { hidden: boolean }) {
  return (
    <>
      <div {...hiddenPaneProps(hidden)}>
        <TerminalSlot className="slot" />
      </div>
      <PersistentTerminal onAddSelectionToChat={() => undefined} />
    </>
  )
}

describe('PersistentTerminal rect tracking', () => {
  beforeEach(() => {
    ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    setDocumentHidden(false)
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    windowState = installWindowStateBridge()
    resizeObserverCallback = null
    mutationObserverCallback = null
    mutationObserveCalls = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resizeObserverCallback = callback
        }

        disconnect = vi.fn()
        observe = vi.fn()
        unobserve = vi.fn()
      } as unknown as typeof ResizeObserver
    )
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(callback: MutationCallback) {
          mutationObserverCallback = callback
        }

        disconnect = vi.fn()
        observe = vi.fn((target: Node, options?: MutationObserverInit) => {
          mutationObserveCalls.push({ options, target })
        })
        takeRecords = vi.fn(() => [])
      } as unknown as typeof MutationObserver
    )
  })

  afterEach(() => {
    mount.unmount()
    $terminalTakeover.set(false)
    vi.mocked(ensureTerminal).mockClear()
    vi.mocked(redrawAllTerminals).mockClear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    setDocumentHidden(false)
    delete (window as unknown as { hermesDesktop?: unknown }).hermesDesktop
  })

  it('settles after rect changes instead of polling forever', () => {
    const raf = installRaf()
    let currentRect = rect(10, 20, 200, 100)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => currentRect)

    mount.render(<Harness />)

    expect(raf.request).toHaveBeenCalledTimes(1)

    act(() => {
      raf.runNext()
    })

    expect(raf.request).toHaveBeenCalledTimes(1)
    expect(raf.pending()).toBe(0)

    currentRect = rect(12, 24, 220, 120)
    act(() => {
      resizeObserverCallback?.([], {} as ResizeObserver)
    })

    expect(raf.request).toHaveBeenCalledTimes(2)

    act(() => {
      raf.runNext()
    })

    expect(raf.request).toHaveBeenCalledTimes(3)

    act(() => {
      raf.runNext()
    })

    expect(raf.request).toHaveBeenCalledTimes(3)
    expect(raf.pending()).toBe(0)
  })

  it('remeasures when layout moves the slot without resizing it', () => {
    const raf = installRaf()
    let currentRect = rect(10, 20, 200, 100)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => currentRect)

    mount.render(<Harness />)

    expect(mutationObserveCalls.length).toBeGreaterThan(0)
    expect(mutationObserveCalls.every(call => call.options?.subtree === false)).toBe(true)

    act(() => {
      raf.runNext()
    })

    const overlay = mount.container!.lastElementChild as HTMLElement
    expect(overlay.style.top).toBe('10px')
    expect(overlay.style.left).toBe('20px')
    expect(raf.pending()).toBe(0)

    currentRect = rect(32, 48, 200, 100)
    act(() => {
      mutationObserverCallback?.([], {} as MutationObserver)
    })

    expect(raf.request).toHaveBeenCalledTimes(2)

    act(() => {
      raf.runNext()
    })

    expect(overlay.style.top).toBe('32px')
    expect(overlay.style.left).toBe('48px')

    act(() => {
      raf.runNext()
    })

    expect(raf.pending()).toBe(0)
  })

  it('remeasures from an explicit pane-layout state change', () => {
    const raf = installRaf()
    const before = $paneStates.get()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(10, 20, 200, 100))

    mount.render(<Harness />)
    raf.runNext()
    expect(raf.pending()).toBe(0)

    act(() => {
      $paneStates.set({ ...before, __terminal_rect_test__: { open: true } })
    })

    expect(raf.pending()).toBe(1)

    act(() => {
      raf.runNext()
      $paneStates.set(before)
    })
  })

  it('does not schedule rect RAFs while the Electron window is paused, then resumes when visible', () => {
    const raf = installRaf()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(10, 20, 200, 100))

    mount.render(<Harness />)

    expect(raf.request).toHaveBeenCalledTimes(1)

    act(() => {
      windowState.emit({ isMinimized: true, isVisible: false })
    })

    expect(raf.cancel).toHaveBeenCalledTimes(1)
    expect(raf.pending()).toBe(0)

    act(() => {
      resizeObserverCallback?.([], {} as ResizeObserver)
    })

    expect(raf.request).toHaveBeenCalledTimes(1)

    act(() => {
      windowState.emit({ isMinimized: false, isVisible: true })
    })

    expect(raf.request).toHaveBeenCalledTimes(2)
  })

  it('suspends while unfocused and cancels every callback on unmount', () => {
    const raf = installRaf()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(10, 20, 200, 100))

    mount.render(<Harness />)
    expect(raf.pending()).toBe(1)

    act(() => window.dispatchEvent(new Event('blur')))
    expect(raf.pending()).toBe(0)

    act(() => window.dispatchEvent(new Event('focus')))
    expect(raf.pending()).toBe(1)

    mount.unmount()
    expect(raf.pending()).toBe(0)

    act(() => {
      window.dispatchEvent(new Event('focus'))
      resizeObserverCallback?.([], {} as ResizeObserver)
      mutationObserverCallback?.([], {} as MutationObserver)
    })
    expect(raf.pending()).toBe(0)
  })

  it('hides the overlay but keeps its workspace mounted when the terminal tab becomes inactive', () => {
    const raf = installRaf()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(10, 20, 200, 100))
    $terminalTakeover.set(true)

    mount.render(<HiddenPaneHarness hidden={false} />)

    const overlay = mount.container!.lastElementChild as HTMLElement
    const workspace = mount.container!.querySelector('[data-testid="terminal-workspace"]')

    expect(overlay.style.visibility).toBe('visible')
    expect(overlay.style.opacity).toBe('1')
    expect(overlay.style.pointerEvents).toBe('auto')
    expect(workspace).not.toBeNull()
    expect(mutationObserveCalls.some(call => call.options?.attributeFilter?.includes(PANE_HIDDEN_ATTR))).toBe(true)

    // Let the initial changed-rect follow-up settle. The hidden-pane transition
    // must wake the observer from an otherwise idle state.
    act(() => {
      raf.runNext()
    })
    expect(raf.pending()).toBe(0)

    act(() => {
      mount.root!.render(<HiddenPaneHarness hidden />)
      mutationObserverCallback?.([], {} as MutationObserver)
    })
    expect(raf.pending()).toBe(1)

    act(() => {
      raf.runNext()
    })

    expect(overlay.style.visibility).toBe('hidden')
    expect(overlay.style.opacity).toBe('0')
    expect(overlay.style.pointerEvents).toBe('none')
    expect(mount.container!.querySelector('[data-testid="terminal-workspace"]')).toBe(workspace)

    act(() => {
      raf.runNext()
    })
    expect(raf.pending()).toBe(0)

    act(() => {
      mount.root!.render(<HiddenPaneHarness hidden={false} />)
      mutationObserverCallback?.([], {} as MutationObserver)
    })

    act(() => {
      raf.runNext()
    })

    expect(overlay.style.visibility).toBe('visible')
    expect(overlay.style.opacity).toBe('1')
    expect(overlay.style.pointerEvents).toBe('auto')
    expect(mount.container!.querySelector('[data-testid="terminal-workspace"]')).toBe(workspace)
  })

  it('hides the overlay on a tab switch that happens while the window is unfocused', () => {
    // The trap: the terminal is a tab in the main zone and the user clicks
    // another tab without the window being focused (or right as it blurs).
    // The rect chase is paused then — but visibility is correctness, not perf,
    // so the overlay must still stand down instead of covering the chat with
    // an opaque, pointer-interactive surface until something refocuses.
    installRaf()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(10, 20, 200, 100))
    $terminalTakeover.set(true)

    mount.render(<HiddenPaneHarness hidden={false} />)

    const overlay = mount.container!.lastElementChild as HTMLElement

    expect(overlay.style.visibility).toBe('visible')
    expect(overlay.style.pointerEvents).toBe('auto')

    act(() => {
      vi.mocked(document.hasFocus).mockReturnValue(false)
      window.dispatchEvent(new Event('blur'))
    })

    act(() => {
      mount.root!.render(<HiddenPaneHarness hidden />)
    })

    act(() => {
      mutationObserverCallback?.([], {} as MutationObserver)
    })

    expect(overlay.style.visibility).toBe('hidden')
    expect(overlay.style.opacity).toBe('0')
    expect(overlay.style.pointerEvents).toBe('none')
    // The PTY survives — only the overlay stands down.
    expect(mount.container!.querySelector('[data-testid="terminal-workspace"]')).not.toBeNull()
  })

  it('hands slot ownership cleanly between bottom pane and sidebar slots without mutating takeover', () => {
    installRaf()
    const paneRect = rect(400, 0, 800, 200)
    const sidebarRect = rect(40, 900, 360, 560)

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('sidebar-slot')) {
        return sidebarRect
      }

      return paneRect
    })

    function DualHarness({ showSidebar }: { showSidebar: boolean }) {
      return (
        <>
          <div {...hiddenPaneProps(true)}>
            <TerminalSlot className="pane-slot" />
          </div>
          {showSidebar && <TerminalSlot activate className="sidebar-slot" />}
          <PersistentTerminal onAddSelectionToChat={() => undefined} />
        </>
      )
    }

    mount.render(<DualHarness showSidebar />)

    const overlay = mount.container!.querySelector('[data-persistent-terminal]') as HTMLElement

    // The sidebar slot activates the workspace on its own without flipping $terminalTakeover.
    expect($terminalTakeover.get()).toBe(false)
    expect(ensureTerminal).toHaveBeenCalled()
    expect(overlay.style.visibility).toBe('visible')
    expect(overlay.style.left).toBe('900px')
    expect(overlay.style.width).toBe('360px')
    expect(mount.container!.querySelector('[data-testid="terminal-workspace"]')).not.toBeNull()

    // Unmounting the sidebar slot hands back to the hidden bottom slot cleanly,
    // keeping the workspace mounted while hiding the overlay.
    act(() => {
      mount.root!.render(<DualHarness showSidebar={false} />)
    })

    expect(overlay.style.visibility).toBe('hidden')
    expect(overlay.style.opacity).toBe('0')
    expect(mount.container!.querySelector('[data-testid="terminal-workspace"]')).not.toBeNull()
  })

  it('preserves last non-zero dimensions on slot unmount and redraws when re-shown', () => {
    installRaf()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(40, 80, 420, 300))

    function ToggleSlotHarness({ mountedSlot }: { mountedSlot: boolean }) {
      return (
        <>
          {mountedSlot && <TerminalSlot activate className="slot" />}
          <PersistentTerminal onAddSelectionToChat={() => undefined} />
        </>
      )
    }

    mount.render(<ToggleSlotHarness mountedSlot />)
    const overlay = mount.container!.querySelector('[data-persistent-terminal]') as HTMLElement

    expect(overlay.style.visibility).toBe('visible')
    expect(overlay.style.width).toBe('420px')
    expect(overlay.style.height).toBe('300px')
    vi.mocked(redrawAllTerminals).mockClear()

    act(() => {
      mount.root!.render(<ToggleSlotHarness mountedSlot={false} />)
    })

    // Hidden without collapsing the WebGL host to 0×0.
    expect(overlay.style.visibility).toBe('hidden')
    expect(overlay.style.width).toBe('420px')
    expect(overlay.style.height).toBe('300px')

    act(() => {
      mount.root!.render(<ToggleSlotHarness mountedSlot />)
    })

    expect(overlay.style.visibility).toBe('visible')
    expect(redrawAllTerminals).toHaveBeenCalledTimes(1)
  })

  it('raises stacking above fullscreen workspace sidebars', () => {
    installRaf()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(44, 52, 1200, 760))

    function FullscreenHarness({ fullscreen }: { fullscreen: boolean }) {
      return (
        <>
          <aside className={fullscreen ? 'aro-workspace-sidebar is-fullscreen' : 'aro-workspace-sidebar'}>
            <TerminalSlot activate className="slot" />
          </aside>
          <PersistentTerminal onAddSelectionToChat={() => undefined} />
        </>
      )
    }

    mount.render(<FullscreenHarness fullscreen={false} />)
    const overlay = mount.container!.querySelector('[data-persistent-terminal]') as HTMLElement
    expect(overlay.style.zIndex).toBe('4')

    act(() => {
      mount.root!.render(<FullscreenHarness fullscreen />)
      mutationObserverCallback?.([], {} as MutationObserver)
    })

    // Flush the mutation-scheduled measure.
    act(() => {
      // Force measure via re-render + resize when RAF is mocked.
      window.dispatchEvent(new Event('resize'))
    })

    // Mount directly in fullscreen to verify initial synchronous measurement too.
    mount.unmount()
    mount.render(<FullscreenHarness fullscreen />)
    const fullscreenOverlay = mount.container!.querySelector('[data-persistent-terminal]') as HTMLElement
    expect(fullscreenOverlay.style.zIndex).toBe('51')
  })
})
