import { useStore } from '@nanostores/react'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import { $directRuntimeReady, $directStdioActive } from '@/adapters/runtime'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { AlertTriangle, RefreshCw, Wrench } from '@/lib/icons'
import { $desktopBoot, exitOfflineWorkspaceMode } from '@/store/boot'

import { localBootFailureCopy } from './boot-failure-cause'

/**
 * Non-blocking status strip rendered when the user continues into the OLYQA
 * workspace while the agent backend is unavailable. Keeps files, tasks,
 * rules, and local navigation usable while exposing one-click retry and
 * full recovery details.
 */
export function OfflineRuntimeBanner() {
  const boot = useStore($desktopBoot)
  const { t } = useI18n()
  const [retrying, setRetrying] = useState(false)
  // The failed boot is the hermes-serve compatibility backend; a ready native
  // worker means the agent runtime IS available, so the warning would be false.
  const nativeTransport = useStore($directStdioActive)
  const nativeReady = useStore($directRuntimeReady)

  if (!boot.offlineMode || !boot.error || boot.running || (nativeTransport && nativeReady)) {
    return null
  }

  const failureCopy = localBootFailureCopy(boot.error, t.boot.causes)

  const handleRetry = async () => {
    setRetrying(true)

    try {
      await window.hermesDesktop?.resetBootstrap?.().catch(() => undefined)
      exitOfflineWorkspaceMode()
      window.location.reload()
    } finally {
      setRetrying(false)
    }
  }

  // Inside the chat column, just above the composer (like Claude), not floating over both panes.
  // shortcut: the chat surface is looked up at render; if it mounts later the banner stays window-fixed until the next boot change.
  const surface = document.querySelector<HTMLElement>('[data-chat-surface]')

  const banner = (
    <div
      className={
        surface
          ? 'aro-offline-banner absolute inset-x-0 z-(--z-floating-widget) mx-auto'
          : 'aro-offline-banner fixed inset-x-4 bottom-40 z-(--z-floating-widget) mx-auto'
      }
      data-testid="offline-runtime-banner"
      role="status"
    >
      <AlertTriangle aria-hidden="true" className="size-4 shrink-0 text-(--aro-status-warn)" />
      <div className="min-w-0 flex-1 truncate text-aro-sm">
        <span className="font-medium text-foreground">{t.boot.offlineBanner.title}</span>
        <span className="text-muted-foreground"> · {failureCopy.headline}</span>
      </div>
      <Button
        data-testid="offline-retry-backend"
        disabled={retrying}
        onClick={() => void handleRetry()}
        size="xs"
        variant="ghost"
      >
        <RefreshCw />
        {t.boot.offlineBanner.restart}
      </Button>
      <Button
        data-testid="offline-open-recovery"
        disabled={retrying}
        onClick={exitOfflineWorkspaceMode}
        size="xs"
        variant="ghost"
      >
        <Wrench />
        {t.boot.offlineBanner.details}
      </Button>
    </div>
  )

  return surface ? createPortal(banner, surface) : banner
}
