import { useStore } from '@nanostores/react'
import { atom, type WritableAtom } from 'nanostores'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { usePaneVisible } from '@/components/pane-shell/pane-visibility'

/** The title bar's two spots for the open chat's header. Null while no title bar offers them (a bare render, a pop-out),
 *  in which case the chat header draws its own row. */
export const $titlebarTitleSlot = atom<HTMLElement | null>(null)
export const $titlebarActionsSlot = atom<HTMLElement | null>(null)
/** Where the side panel's tabs go while the panel stands against the window's right edge, right under the title bar. */
export const $titlebarPanelSlot = atom<HTMLElement | null>(null)
/** Width of the side panel whose tabs the title bar holds; 0 when the panel draws its own tab row. */
export const $titlebarPanelWidth = atom(0)

/** Draws its children in a title bar spot when there is one, in place otherwise.
 *  A chat parked behind another tab stays mounted, but the shared title bar must never show its title or act on it. */
export function TitlebarSlot({ children, slot }: { children: ReactNode; slot: WritableAtom<HTMLElement | null> }) {
  const node = useStore(slot)
  const shown = usePaneVisible()

  if (!node) {
    return children
  }

  return shown ? createPortal(children, node) : null
}
