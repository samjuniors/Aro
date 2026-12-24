import { useStore } from '@nanostores/react'
import { useEffect, useRef, useState } from 'react'

import { AroStartupMark } from '@/components/startup/aro-startup-mark'
import { prefersReducedMotion } from '@/hooks/use-media-query'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { $desktopBoot } from '@/store/boot'
import { $firstRunSetupVisible } from '@/store/first-run'
import { $gatewaySwitching } from '@/store/gateway-switch'
import { guidedOnboardingActive } from '@/store/onboarding-gate'
import { $gatewayState } from '@/store/session'

// Exit choreography (ms): subtle 200–350ms fade into the workspace.
const FADE_OUT_MS = 280

// Dev affordance: a warm Cmd+R reconnects almost instantly, so the overlay
// only flashes. Load with `?connecting=1` to force a looping preview.
const PREVIEW_CONNECT_MS = 2600
const PREVIEW_REPLAY_MS = 1100

type Phase = 'live' | 'fade-out' | 'gone'

function forcedPreview(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return false
  }

  try {
    return new URLSearchParams(window.location.search).get('connecting') === '1'
  } catch {
    return false
  }
}

/**
 * Premium OLYQA Startup Screen.
 *
 * Renders the satin-silver OLYQA mark against the app's canvas: it settles in,
 * a restrained specular light sweep passes over it, and a hairline under it
 * follows the real boot progress.
 * Follows OLYQA's boot and connection state machine, yielding smoothly on completion,
 * errors, or guided onboarding.
 */
export function GatewayConnectingOverlay() {
  const { t } = useI18n()

  const gatewayState = useStore($gatewayState)
  const boot = useStore($desktopBoot)
  const gatewaySwitching = useStore($gatewaySwitching)
  const firstRunSetup = useStore($firstRunSetupVisible)
  const [previewing] = useState(forcedPreview)
  const reduce = prefersReducedMotion()

  const [phase, setPhase] = useState<Phase>('live')
  // Once cold boot has completed once, never resurrect the fullscreen overlay
  // — soft gateway switches keep the shell and reskeleton the sidebar instead.
  const coldBootDoneRef = useRef(false)

  if (!boot.running && boot.progress >= 100 && !boot.error) {
    coldBootDoneRef.current = true
  }

  // The full-screen connecting overlay is for initial boot only. After a
  // healthy boot, flaky networks / sleep-wake can drop the socket and flip the
  // gateway state back to closed/error while the app reconnects. Do not cover
  // the chat then — users should still be able to type drafts, open settings,
  // and recover instead of staring at a modal startup screen.
  const initialBootActive = boot.visible || boot.running || boot.progress < 100

  const connecting =
    !coldBootDoneRef.current &&
    !gatewaySwitching &&
    gatewayState !== 'open' &&
    !boot.error &&
    !boot.offlineMode &&
    initialBootActive

  // Latches once we've actually shown the overlay, so the brief frame where
  // gatewayState flips to "open" (connecting -> false) before the exit phase
  // kicks in doesn't unmount us and cause a flash.
  const shownRef = useRef(false)

  if (previewing || connecting) {
    shownRef.current = true
  }

  // Kick off the exit when connected: real connect, or a faked timer in preview.
  useEffect(() => {
    if (phase !== 'live') {
      return
    }

    if (previewing) {
      const id = window.setTimeout(() => setPhase('fade-out'), PREVIEW_CONNECT_MS)

      return () => window.clearTimeout(id)
    }

    if (gatewayState === 'open' && shownRef.current) {
      // Under reduced motion, skip the fade transition and jump straight to gone
      // so the overlay unmounts the instant the gateway opens. E2E screenshots
      // rely on this to avoid catching the overlay mid-fade.
      setPhase(reduce ? 'gone' : 'fade-out')
    }
  }, [phase, previewing, gatewayState, reduce])

  // Advance the exit choreography: fade-out -> gone.
  useEffect(() => {
    if (phase === 'fade-out') {
      const id = window.setTimeout(() => setPhase('gone'), FADE_OUT_MS)

      return () => window.clearTimeout(id)
    }

    // Preview replays so we can keep watching the transition in dev.
    if (phase === 'gone' && previewing) {
      const id = window.setTimeout(() => setPhase('live'), PREVIEW_REPLAY_MS)

      return () => window.clearTimeout(id)
    }
  }, [phase, previewing])

  // Boot failed or user chose offline workspace mode — yield immediately.
  if ((boot.error || boot.offlineMode) && !previewing) {
    return null
  }

  // Real connect: once the fade finishes, get out of the way for good.
  if (phase === 'gone' && !previewing) {
    return null
  }

  // Never showed (e.g. gateway already up on a warm reload) — stay out.
  if (!previewing && !connecting && !shownRef.current) {
    return null
  }

  // First-run setup owns the window; under its translucent surface this logo would show through.
  if (!previewing && firstRunSetup) {
    return null
  }

  // The guided first launch has its own opening. The guide's surface stays,
  // this one yields.
  if (!previewing && guidedOnboardingActive()) {
    return null
  }

  const leaving = phase !== 'live'
  const overlayHidden = phase === 'fade-out' || phase === 'gone'

  return (
    <div
      aria-busy={phase === 'live' && (previewing || connecting)}
      aria-label={t.aroUi.loadingAro}
      className={cn(
        'fixed inset-0 z-(--z-connecting) grid place-items-center bg-(--ui-chat-surface-background) select-none transition-opacity duration-aro-panel ease-out',
        overlayHidden ? 'pointer-events-none opacity-0' : 'opacity-100'
      )}
      // Masks the whole app while booting — must stay filled under window
      // glass or the shell shows through. Contract: `[data-glass-opaque]`
      // in styles.css.
      data-glass-opaque=""
      data-slot="gateway-connecting-overlay"
      role="status"
    >
      <div
        className={cn(
          'flex flex-col items-center justify-center transition-[opacity,transform] duration-aro-panel ease-out',
          leaving ? 'scale-95 opacity-0' : 'scale-100 opacity-100'
        )}
      >
        <AroStartupMark
          animated={phase === 'live'}
          className="w-12 sm:w-14 h-auto max-w-[56px]"
          size={52}
        />
        {/* Real boot progress as a hairline, so a slow first start reads as
            moving rather than stalled. Scales, never resizes. */}
        <span
          aria-hidden="true"
          className="mt-6 block h-px w-16 overflow-hidden bg-(--aro-line)"
          data-slot="startup-progress"
        >
          <span
            className="block h-full origin-left bg-aro-ink-3 transition-transform duration-aro-hero ease-(--aro-ease-out-quint)"
            style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, (previewing ? 60 : boot.progress) / 100))})` }}
          />
        </span>
      </div>
    </div>
  )
}
