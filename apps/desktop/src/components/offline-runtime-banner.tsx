import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { $directRuntimeReady } from '@/adapters/runtime'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { AlertTriangle, RefreshCw, Wrench } from '@/lib/icons'
import { $preferredLocalTransport } from '@/store/aro-transport'
import { $desktopBoot, exitOfflineWorkspaceMode } from '@/store/boot'

import { localBootFailureCopy } from './boot-failure-cause'

/**
 * Non-blocking status strip rendered when the user continues into the Aro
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
  const nativeTransport = useStore($preferredLocalTransport) === 'direct-stdio'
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

  return (
    <div
      className="fixed inset-x-4 bottom-40 z-(--z-floating-widget) mx-auto flex max-w-136 flex-wrap items-center gap-3 rounded-overlay border border-(--stroke-nous) bg-(--ui-chat-bubble-background) px-4 py-2.5 shadow-nous"
      data-testid="offline-runtime-banner"
      role="status"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-(--aro-status-warn)" />
        <div className="min-w-0">
          <div className="text-aro-xs font-semibold text-foreground">
            {t.boot.offlineBanner.title}
          </div>
          <p className="truncate text-aro-xs text-muted-foreground">{failureCopy.headline}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          data-testid="offline-retry-backend"
          disabled={retrying}
          onClick={() => void handleRetry()}
          size="xs"
          variant="secondary"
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
    </div>
  )
}
