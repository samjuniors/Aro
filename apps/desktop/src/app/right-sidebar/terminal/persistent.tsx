import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { isElementInHiddenPane, PANE_HIDDEN_ATTR } from '@/components/pane-shell/pane-visibility'
import { $layoutTree } from '@/components/pane-shell/tree/store'
import { markRightPanePerf } from '@/debug/right-pane-events'
import { createRendererLoopPauseController } from '@/lib/renderer-loop-pause'
import { $paneStates } from '@/store/panes'

import { $terminalTakeover } from '../store'

import { ensureTerminal, redrawAllTerminals } from './terminals'
import { TerminalWorkspace } from './workspace'

/**
 * One xterm Terminal mounted at the layout root and CSS-overlayed onto
 * whichever `<TerminalSlot />` is active. Moving the host DOM detaches xterm's
 * WebGL renderer (it observes its own attachment) and resets the screen, so
 * the host stays put and we chase the slot's bounding rect with position:fixed.
 *
 * Multiple surfaces can mount a `<TerminalSlot />` (the dockable bottom pane
 * AND the right-sidebar Terminal tab). Keeping an ordered registry lets the
 * currently visible slot own the overlay without clobbering or blanking the
 * other when one mounts or unmounts.
 */

interface TerminalSlotEntry {
  activate: boolean
  element: HTMLElement
  id: number
}

let nextSlotId = 1
const $slots = atom<readonly TerminalSlotEntry[]>([])

function pickActiveSlot(slots: readonly TerminalSlotEntry[]): TerminalSlotEntry | null {
  for (let i = slots.length - 1; i >= 0; i -= 1) {
    if (!isElementInHiddenPane(slots[i].element)) {
      return slots[i]
    }
  }

  return slots.at(-1) ?? null
}

function isSlotInFullscreen(slot: HTMLElement): boolean {
  return Boolean(slot.closest('.is-fullscreen'))
}

function isSlotInTopLayerPopover(slot: HTMLElement): boolean {
  try {
    return Boolean(slot.closest(':popover-open'))
  } catch {
    return false
  }
}

const SLOT_CLASS = 'relative flex min-h-0 min-w-0 flex-1 flex-col'

interface TerminalSlotProps {
  /** Whether mounting this slot should activate & ensure a terminal without
   *  flipping the bottom pane's `$terminalTakeover` store. */
  activate?: boolean
  className?: string
}

export function TerminalSlot({ activate = false, className = SLOT_CLASS }: TerminalSlotProps) {
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = ref.current

    if (!el) {
      return
    }

    const entry: TerminalSlotEntry = { activate, element: el, id: nextSlotId++ }
    $slots.set([...$slots.get(), entry])

    return () => {
      $slots.set($slots.get().filter(item => item.id !== entry.id))
    }
  }, [activate])

  return <div className={className} data-terminal-slot="" ref={ref} />
}

interface PersistentTerminalProps {
  onAddSelectionToChat: (text: string, label?: string) => void
}

interface Rect {
  fullscreen: boolean
  hidden: boolean
  top: number
  topLayer: boolean
  left: number
  width: number
  height: number
}

const sameRect = (a: Rect | null, b: Rect) =>
  !!a &&
  a.fullscreen === b.fullscreen &&
  a.hidden === b.hidden &&
  a.topLayer === b.topLayer &&
  a.top === b.top &&
  a.left === b.left &&
  a.width === b.width &&
  a.height === b.height

export function PersistentTerminal({ onAddSelectionToChat }: PersistentTerminalProps) {
  const slots = useStore($slots)
  const terminalTakeover = useStore($terminalTakeover)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const [, bumpSlotPick] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [ready, setReady] = useState(false)

  const activeEntry = pickActiveSlot(slots)
  const slot = activeEntry?.element ?? null
  const slotActivates = activeEntry?.activate ?? false
  const hasMultipleSlots = slots.length > 1

  // Re-evaluate slot priority whenever layout visibility changes and more than
  // one slot is mounted (e.g. closing the right sidebar returns ownership to an
  // open bottom terminal pane).
  useEffect(() => {
    if (!hasMultipleSlots) {
      return
    }

    const repick = () => bumpSlotPick(n => n + 1)
    const unsubscribeLayout = $layoutTree.listen(repick)
    const unsubscribePanes = $paneStates.listen(repick)

    return () => {
      unsubscribeLayout()
      unsubscribePanes()
    }
  }, [hasMultipleSlots])

  // VS Code parity: once the pane has ever been opened, keep the terminals
  // mounted — and their shells alive — even while hidden. Hiding the pane just
  // collapses the slot, so the overlay below goes invisible; nothing is torn
  // down. Only an explicit per-tab close kills a PTY. Re-opening re-ensures one
  // terminal exists (covers having closed the last tab).
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if ((terminalTakeover || slotActivates) && ready) {
      setMounted(true)
      ensureTerminal()
    }
  }, [terminalTakeover, slotActivates, ready])

  useLayoutEffect(() => {
    if (!slot) {
      // Preserve the last non-zero dimensions while hidden so the mounted WebGL
      // canvas doesn't collapse to 0×0 across sidebar tab switches.
      setRect(prev => (prev ? { ...prev, fullscreen: false, hidden: true, topLayer: false } : null))

      return
    }

    let prev: Rect | null = null
    let frame = 0
    let stopped = false
    let pendingReason = 'initial'
    let pauseController: ReturnType<typeof createRendererLoopPauseController> | null = null

    const rendererPaused = () => pauseController?.isPaused() ?? document.visibilityState === 'hidden'

    const cancelFrame = () => {
      if (frame !== 0) {
        window.cancelAnimationFrame(frame)
        frame = 0
      }
    }

    // Visibility is CORRECTNESS, not perf. The rect chase below forces layout,
    // so it stays gated on the renderer pause — but `hidden` is a cheap
    // attribute walk, and skipping it while paused strands the overlay over a
    // tab the user has already switched away from: the terminal keeps covering
    // the chat, opaque and pointer-interactive, until something refocuses the
    // window. Sample it on every wake, paused or not.
    const syncHidden = () => {
      const hidden = isElementInHiddenPane(slot)
      const fullscreen = isSlotInFullscreen(slot)
      const topLayer = isSlotInTopLayerPopover(slot)

      if (prev && (prev.hidden !== hidden || prev.fullscreen !== fullscreen || prev.topLayer !== topLayer)) {
        prev = { ...prev, fullscreen, hidden, topLayer }
        setRect(prev)
      }

      if (hidden && $slots.get().length > 1) {
        bumpSlotPick(n => n + 1)
      }
    }

    const measure = (reason: string): boolean => {
      if (rendererPaused()) {
        syncHidden()

        return false
      }

      markRightPanePerf('terminal-measure', reason)
      const r = slot.getBoundingClientRect()
      // floor top/left + ceil right/bottom: overlay always covers the slot's
      // full pixel footprint, so half-pixel rects can't leak page bg through.
      const top = Math.floor(r.top)
      const left = Math.floor(r.left)
      const hidden = isElementInHiddenPane(slot)

      // Inactive keep-alive panes deliberately retain the same rect as the
      // foreground pane, so visibility must be sampled independently.
      const next: Rect = {
        fullscreen: isSlotInFullscreen(slot),
        hidden,
        top,
        topLayer: isSlotInTopLayerPopover(slot),
        left,
        width: Math.ceil(r.right) - left,
        height: Math.ceil(r.bottom) - top
      }

      if (hidden && $slots.get().length > 1) {
        bumpSlotPick(n => n + 1)
      }

      if (!sameRect(prev, next)) {
        prev = next
        setRect(next)

        if (next.width > 0 && next.height > 0) {
          setReady(true)
        }

        return true
      }

      return false
    }

    const scheduleMeasure = (reason = 'unknown') => {
      if (stopped) {
        return
      }

      // Paused: no frame is coming (and none is wanted — the rect chase is the
      // expensive half). Still settle visibility synchronously so a tab switch
      // while the window is unfocused can't leave the overlay stranded.
      if (rendererPaused()) {
        syncHidden()

        return
      }

      if (frame !== 0) {
        return
      }

      pendingReason = reason
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const reason = pendingReason

        if (measure(reason)) {
          scheduleMeasure('settle')
        }
      })
    }

    const handleVisibilityChange = () => {
      if (rendererPaused()) {
        cancelFrame()
        syncHidden()

        return
      }

      scheduleMeasure('visibility')
    }

    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
          scheduleMeasure('resize-observer')
        })

    const positionObserver =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
          scheduleMeasure('ancestor-mutation')
        })

    pauseController = createRendererLoopPauseController(handleVisibilityChange, { pauseWhenUnfocused: true })

    if (measure('initial')) {
      scheduleMeasure('settle')
    }

    observer?.observe(slot)

    const handleScroll = () => scheduleMeasure('scroll')
    const scrollTargets: Array<HTMLElement | Window> = [window]
    window.addEventListener('scroll', handleScroll)

    for (let node: HTMLElement | null = slot; node; node = node.parentElement) {
      positionObserver?.observe(node, {
        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'data-state', 'popover', PANE_HIDDEN_ATTR],
        attributes: true,
        childList: true,
        subtree: false
      })
      // Scroll does not bubble. Listen only on the slot's own ancestor chain,
      // so a transcript/file-tree/xterm viewport scroll elsewhere cannot wake
      // terminal positioning.
      node.addEventListener('scroll', handleScroll)
      scrollTargets.push(node)
    }

    // Nested layout-tree and pane-state commits can move the slot without
    // changing its own size. Subscribe to the actual layout authorities instead
    // of observing every descendant mutation under every ancestor (chat stream
    // and file-tree updates are unrelated and used to wake this tracker).
    const unsubscribeLayout = $layoutTree.listen(() => scheduleMeasure('layout-tree'))
    const unsubscribePanes = $paneStates.listen(() => scheduleMeasure('pane-state'))

    const handleResize = () => scheduleMeasure('window-resize')

    window.addEventListener('resize', handleResize)

    return () => {
      stopped = true
      cancelFrame()
      observer?.disconnect()
      positionObserver?.disconnect()
      unsubscribeLayout()
      unsubscribePanes()
      window.removeEventListener('resize', handleResize)
      scrollTargets.forEach(target => target.removeEventListener('scroll', handleScroll))
      pauseController?.dispose()
    }
  }, [slot])

  const visible = Boolean(rect && !rect.hidden && rect.width > 0 && rect.height > 0)
  const topLayer = Boolean(rect?.topLayer)
  const wasVisibleRef = useRef(visible)

  // Re-entering a visible slot after being hidden (e.g. right-sidebar tab switch)
  // can reveal a stale WebGL frame even when dimensions didn't change.
  // This is a previous-visibility edge detector, not a mirror of current atom state.
  // eslint-disable-next-line no-restricted-syntax
  useEffect(() => {
    const wasVisible = wasVisibleRef.current
    wasVisibleRef.current = visible

    if (mounted && visible && !wasVisible) {
      redrawAllTerminals?.()
    }
  }, [mounted, visible])

  // When the host slot sits inside a fullscreen top-layer popover (workspace
  // sidebar fullscreen), promote the terminal overlay into the top layer too
  // so it paints above the fullscreen panel rather than disappearing behind it.
  useLayoutEffect(() => {
    const overlay = overlayRef.current

    if (!overlay || typeof overlay.showPopover !== 'function') {
      return
    }

    const isOpen = () => {
      try {
        return overlay.matches(':popover-open')
      } catch {
        return false
      }
    }

    if (visible && topLayer) {
      if (!isOpen()) {
        try {
          overlay.showPopover()
        } catch {
          // Ignore if already open or disconnected.
        }
      }

      return () => {
        if (isOpen()) {
          try {
            overlay.hidePopover()
          } catch {
            // Ignore teardown races.
          }
        }
      }
    }

    if (isOpen()) {
      try {
        overlay.hidePopover()
      } catch {
        // Ignore.
      }
    }
  }, [visible, topLayer])

  const style: CSSProperties = {
    position: 'fixed',
    inset: 'auto',
    margin: 0,
    padding: 0,
    border: 0,
    top: rect?.top ?? 0,
    left: rect?.left ?? 0,
    width: rect?.width ?? 0,
    height: rect?.height ?? 0,
    display: 'flex',
    flexDirection: 'column',
    visibility: visible ? 'visible' : 'hidden',
    // Electron may keep xterm's WebGL canvas visually composited after an
    // ancestor becomes visibility:hidden. Opacity clears that compositor layer
    // while preserving the mounted DOM, terminal dimensions, and live PTY.
    opacity: visible ? 1 : 0,
    pointerEvents: visible ? 'auto' : 'none',
    zIndex: rect?.fullscreen ? 51 : 4,
    // Match the live skin surface so the header strip (transparent) and body
    // read as one cohesive pane instead of revealing a near-black slab behind.
    backgroundColor: 'var(--ui-terminal-surface-background)',
    contain: 'layout size paint'
  }

  // Defer the FIRST mount until the pane is open and the slot has real dims —
  // booting xterm/node-pty at 0×0 starts the shell at 80×24 and spawns a visible
  // conhost on Windows. After that `mounted` latches: shells persist while hidden.
  return (
    <div
      aria-hidden={!visible}
      data-persistent-terminal=""
      popover={topLayer ? 'manual' : undefined}
      ref={overlayRef}
      style={style}
    >
      {mounted && <TerminalWorkspace onAddSelectionToChat={onAddSelectionToChat} />}
    </div>
  )
}
