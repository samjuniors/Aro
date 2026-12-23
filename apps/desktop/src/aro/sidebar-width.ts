import { $layoutTree } from '@/components/pane-shell/tree/store'

const LEFT = '--aro-sidebar-live-width'
const RIGHT = '--aro-sidebar-live-right'

/** The sidebar is resizable and can stand on either side; the title bar and the pages beside it line up with its real
 *  edge. Each side's width is 0 while the sidebar is closed or on the other side. */
export function publishSidebarWidth(node: HTMLElement | null) {
  if (!node || typeof ResizeObserver === 'undefined') {
    return
  }

  const root = document.documentElement

  const publish = () => {
    const box = node.getBoundingClientRect()
    const onLeft = box.left <= 2
    const onRight = !onLeft && Math.abs(box.right - window.innerWidth) <= 2

    root.style.setProperty(LEFT, onLeft ? `${node.offsetWidth}px` : '0px')
    root.style.setProperty(RIGHT, onRight ? `${node.offsetWidth}px` : '0px')
  }

  const observer = new ResizeObserver(publish)
  observer.observe(node)
  // Swapping sides moves the sidebar without resizing it.
  let frame = 0

  const stopListening = $layoutTree.listen(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(publish)
  })

  return () => {
    cancelAnimationFrame(frame)
    stopListening()
    observer.disconnect()
    root.style.removeProperty(LEFT)
    root.style.removeProperty(RIGHT)
  }
}
