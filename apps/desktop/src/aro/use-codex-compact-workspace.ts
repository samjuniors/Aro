import { useStore } from '@nanostores/react'
import { useEffect } from 'react'

import { $paneVisible } from '@/components/pane-shell/tree/store'
import { useMediaQuery } from '@/hooks/use-media-query'
import { $sidebarOpen, setSidebarOpen } from '@/store/layout'
import { $paneStates, setPaneWidthOverride } from '@/store/panes'

export function useCodexCompactWorkspace() {
  const narrow = useMediaQuery('(max-width: 1100px)')
  const toolsOpen = useStore($paneVisible('files'))
  const codex = document.documentElement.dataset.aroUi === 'true'

  useEffect(() => {
    if (!codex || !narrow || !toolsOpen) {
      return
    }

    const sidebarWasOpen = $sidebarOpen.get()
    const previousWidth = $paneStates.get().files?.widthOverride
    let appliedWidth: number | undefined

    const fitTools = () => {
      // A user dragging the divider owns its new size until this layout ends.
      if (appliedWidth !== undefined && $paneStates.get().files?.widthOverride !== appliedWidth) {
        return
      }
      appliedWidth = Math.min(previousWidth ?? Infinity, Math.floor((window.innerWidth - 52) / 2))
      setPaneWidthOverride('files', appliedWidth)
    }

    if (sidebarWasOpen) {
      setSidebarOpen(false)
    }
    fitTools()
    window.addEventListener('resize', fitTools)

    return () => {
      window.removeEventListener('resize', fitTools)

      if (sidebarWasOpen) {
        setSidebarOpen(true)
      }

      if ($paneStates.get().files?.widthOverride === appliedWidth) {
        setPaneWidthOverride('files', previousWidth)
      }
    }
  }, [codex, narrow, toolsOpen])
}
