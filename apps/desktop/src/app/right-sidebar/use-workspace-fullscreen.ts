import { type RefObject, useLayoutEffect } from 'react'

// The native top layer escapes pane containment without moving/remounting a
// terminal, editor, or browser. Its state survives expand/restore unchanged.
export function useWorkspaceFullscreen(ref: RefObject<HTMLElement | null>, fullscreen: boolean) {
  useLayoutEffect(() => {
    const panel = ref.current

    if (!fullscreen || !panel?.showPopover) {
      return
    }

    panel.showPopover()

    return () => {
      if (panel.hasAttribute('popover')) {
        panel.hidePopover()
      }
    }
  }, [fullscreen, ref])
}
