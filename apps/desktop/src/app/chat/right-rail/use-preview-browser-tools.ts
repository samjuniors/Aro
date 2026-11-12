import { type RefObject, useCallback, useRef, useState } from 'react'

import { useI18n } from '@/i18n'
import { notifyError } from '@/store/notifications'

export type PreviewViewport = 'full' | 'mobile' | 'tablet'

export interface PreviewToolsGuest extends HTMLElement {
  getWebContentsId?: () => number
  getZoomFactor?: () => number
  setZoomFactor?: (factor: number) => void
}

export interface PreviewBrowserTools {
  capture: () => Promise<void>
  capturing: boolean
  setViewport: (viewport: PreviewViewport) => void
  setZoom: (percent: number) => void
  syncZoom: () => void
  viewport: PreviewViewport
  zoomPercent: number
}

/** Presentation stays with this guest; zooming a page never zooms the app. */
export function usePreviewBrowserTools(guestRef: RefObject<PreviewToolsGuest | null>): PreviewBrowserTools {
  const { t } = useI18n()
  const [viewport, setViewport] = useState<PreviewViewport>('full')
  const [zoomPercent, setZoomPercent] = useState(100)
  const [capturing, setCapturing] = useState(false)
  const capturePending = useRef(false)

  const syncZoom = useCallback(
    () => setZoomPercent(Math.round((guestRef.current?.getZoomFactor?.() ?? 1) * 100)),
    [guestRef]
  )

  const setZoom = (percent: number) => {
    const guest = guestRef.current

    if (!guest?.setZoomFactor) {
      return
    }

    try {
      guest.setZoomFactor(Math.min(300, Math.max(25, percent)) / 100)
      syncZoom()
    } catch (error) {
      notifyError(error, t.preview.web.pageZoom)
    }
  }

  const capture = async () => {
    if (capturePending.current) {
      return
    }

    capturePending.current = true
    setCapturing(true)

    try {
      const webContentsId = guestRef.current?.getWebContentsId?.()

      if (!webContentsId || !window.hermesDesktop?.capturePreview) {
        throw new Error(t.preview.web.unreachableDescription)
      }

      const dataUrl = await window.hermesDesktop.capturePreview({ webContentsId })
      const link = document.createElement('a')
      link.download = 'aro-browser.png'
      link.href = dataUrl
      link.click()
    } catch (error) {
      notifyError(error, t.desktop.imageDownloadFailed)
    } finally {
      capturePending.current = false
      setCapturing(false)
    }
  }

  return { capture, capturing, setViewport, setZoom, syncZoom, viewport, zoomPercent }
}
