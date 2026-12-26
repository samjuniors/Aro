import { useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { LogView } from '@/components/ui/log-view'
import type {
  DesktopBootstrapEvent,
  DesktopBootstrapStageResult,
  DesktopBootstrapState
} from '@/global'
import { useI18n } from '@/i18n'
import { Globe, Loader2 } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { $firstRunSetupVisible } from '@/store/first-run'

import { localCardPresentation } from './desktop-install-local-card'
import { AroFillMark } from './first-run/aro-fill-mark'
import { isSetupLogLineShown } from './first-run/setup-log-line'
import { SetupFrame } from './onboarding/setup-frame'
import { FirstRunRemoteSetup } from './remote-setup/first-run'

/**
 * DesktopInstallOverlay
 *
 * Renders the first-launch install progress for Hermes Agent. Mounted always;
 * shows itself only when main.ts reports an in-flight bootstrap (state.active)
 * OR an error from a completed-failed bootstrap (state.error). When the
 * bootstrap finishes successfully the overlay fades out and the rest of the
 * app (existing onboarding overlay -> main UI) takes over.
 *
 * Subscribes to two channels:
 *   - getBootstrapState()           -- initial snapshot on mount
 *   - onBootstrapEvent(callback)    -- live event stream
 *
 * The reducer is intentionally simple: every event mutates an in-component
 * snapshot the same way main.ts mutates its server-side snapshot. We don't
 * try to reconcile -- if we miss an event (shouldn't happen) the initial
 * getBootstrapState() call will resync the picture on the next render.
 *
 * Stages flagged needs_user_input render with a deliberately subdued style:
 * they're expected to come back as skipped=true (install.ps1 short-circuits
 * them under -NonInteractive). The post-install configuration flow that
 * those stages cover (API key, model, persona, gateway autostart) is handled
 * by the existing DesktopOnboardingOverlay, NOT by the install overlay.
 */

interface DesktopInstallOverlayProps {
  /** When false, the overlay never renders -- useful for dev when we want
   * to suppress it entirely. */
  enabled?: boolean
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err || 'Unknown error')
}

/** Split "lead sentence\nDetails: raw" into [lead, raw]; no marker → [text, null]. */
export function splitFailureDetails(text: string | null): [string, string | null] {
  const value = (text ?? '').trim()
  const marker = value.search(/\n?\s*Details:\s*/)

  if (marker < 0) {
    return [value, null]
  }

  const lead = value.slice(0, marker).trim()

  const detail = value
    .slice(marker)
    .replace(/^\s*Details:\s*/, '')
    .trim()

  return [lead || value, detail || null]
}

const AUTO_INSTALL_KEY = 'aro.firstRun.autoInstall'

const EMPTY_STATE: DesktopBootstrapState = {
  active: false,
  manifest: null,
  stages: {},
  error: null,
  log: [],
  startedAt: null,
  completedAt: null,
  setupChoice: null,
  unsupportedPlatform: null,
  bundled: false
}

function applyEvent(state: DesktopBootstrapState, ev: DesktopBootstrapEvent): DesktopBootstrapState {
  if (ev.type === 'dismissed') {
    return { ...EMPTY_STATE }
  }

  if (ev.type === 'setup-choice') {
    return {
      ...state,
      active: false,
      manifest: null,
      stages: {},
      error: null,
      setupChoice: ev.active
        ? {
          platform: ev.platform || state.setupChoice?.platform || 'unknown',
          activeRoot: ev.activeRoot || state.setupChoice?.activeRoot || '',
          local: ev.local || state.setupChoice?.local || 'none',
          bundled: Boolean(ev.bundled)
        }
        : null,
      unsupportedPlatform: null,
      bundled: Boolean(ev.bundled)
    }
  }

  if (ev.type === 'manifest') {
    const stages: Record<string, DesktopBootstrapStageResult> = {}

    for (const stage of ev.stages) {
      stages[stage.name] = { state: 'pending', durationMs: null, startedAt: null, json: null, error: null }
    }

    return {
      ...state,
      active: true,
      manifest: { type: 'manifest', stages: ev.stages, protocolVersion: ev.protocolVersion },
      stages,
      error: null,
      setupChoice: null,
      startedAt: state.startedAt || Date.now()
    }
  }

  if (ev.type === 'stage') {
    const prev = state.stages[ev.name]

    return {
      ...state,
      stages: {
        ...state.stages,
        [ev.name]: {
          state: ev.state,
          durationMs: ev.durationMs ?? null,
          // Stamp the start time on the running transition so the UI can show
          // a live elapsed timer; preserve it across repeated running events.
          startedAt: ev.state === 'running' ? (prev?.startedAt ?? Date.now()) : (prev?.startedAt ?? null),
          json: ev.json ?? null,
          error: ev.error ?? null
        }
      }
    }
  }

  if (ev.type === 'log') {
    const next = state.log.concat({ ts: Date.now(), stage: ev.stage ?? null, line: ev.line, stream: ev.stream })

    while (next.length > 500) {
      next.shift()
    }

    return { ...state, log: next }
  }

  if (ev.type === 'complete') {
    return { ...state, active: false, completedAt: Date.now(), error: null }
  }

  if (ev.type === 'failed') {
    return { ...state, active: false, error: ev.error || 'unknown error', setupChoice: null }
  }

  if (ev.type === 'unsupported-platform') {
    return {
      ...state,
      active: false,
      setupChoice: null,
      unsupportedPlatform: {
        platform: ev.platform,
        activeRoot: ev.activeRoot,
        installCommand: ev.installCommand,
        docsUrl: ev.docsUrl
      }
    }
  }

  return state
}

export function DesktopInstallOverlay({ enabled = true }: DesktopInstallOverlayProps) {
  const { t } = useI18n()
  const copy = t.install

  const [state, setState] = useState<DesktopBootstrapState>(EMPTY_STATE)
  const [logOpen, setLogOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [remoteOpen, setRemoteOpen] = useState(false)
  const logEndRef = useRef<HTMLDivElement | null>(null)


  // Subscribe to bootstrap events + load initial snapshot
  useEffect(() => {
    if (!enabled) {
      return
    }

    const desktop = window.hermesDesktop

    if (!desktop || typeof desktop.onBootstrapEvent !== 'function') {
      return
    }

    let cancelled = false

    desktop
      .getBootstrapState()
      .then(snapshot => {
        if (!cancelled && snapshot) {
          setState(snapshot)
        }
      })
      .catch(() => {
        // Older Electron build without the IPC handler -- bootstrap UI just
        // stays empty, app falls through to existing onboarding flow.
      })

    const off = desktop.onBootstrapEvent(ev => setState(prev => applyEvent(prev, ev)))

    return () => {
      cancelled = true
      off?.()
    }
  }, [enabled])

  // Autoscroll log to bottom when new lines arrive AND the log is open
  useEffect(() => {
    if (logOpen && logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'auto', block: 'end' })
    }
  }, [state.log.length, logOpen])

  // The choice remains mounted while main hands off to local bootstrap. Once
  // a manifest/failure takes ownership (or a later repair presents a fresh
  // choice), this transient button state must not leak across phases — so it
  // records the root it was produced under and is read back only under that
  // same root. Deriving it beats clearing it in an effect: the choice paints
  // as soon as the first snapshot commits, and a click landing before such an
  // effect flushed would have its error wiped before it ever rendered.
  const [localStart, setLocalStart] = useState<{
    root: string | null
    starting: boolean
    error: string | null
  }>({ root: null, starting: false, error: null })

  const activeRoot = state.setupChoice?.activeRoot ?? null
  const forActiveRoot = localStart.root === activeRoot
  const localStarting = forActiveRoot && localStart.starting
  const localStartError = forActiveRoot ? localStart.error : null

  const startLocal = async () => {
    setLocalStart({ root: activeRoot, starting: true, error: null })

    try {
      const desktop = window.hermesDesktop

      if (!desktop || typeof desktop.continueBootstrapLocal !== 'function') {
        throw new Error(copy.localStartUnavailable)
      }

      await desktop.continueBootstrapLocal()
    } catch (err) {
      setLocalStart({ root: activeRoot, starting: false, error: errorMessage(err) })
    }
  }

  // "Try again" after a failed install reloads; pick the install straight back up.
  const offersInstall = state.setupChoice?.local === 'none'

  useEffect(() => {
    if (offersInstall && sessionStorage.getItem(AUTO_INSTALL_KEY)) {
      sessionStorage.removeItem(AUTO_INSTALL_KEY)
      void startLocal()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per setup-choice offer
  }, [offersInstall])

  // Mount logic: show whenever a bootstrap is in flight, completed-with-error,
  // or actively running with a manifest. Hide entirely after a successful
  // completion so the rest of the UI can take over.
  const shouldShow = useMemo(() => {
    if (!enabled) {
      return false
    }

    if (state.active) {
      return true
    }

    if (state.error) {
      return true
    }

    if (state.unsupportedPlatform) {
      return true
    }

    if (state.setupChoice) {
      return true
    }

    return false
  }, [enabled, state.active, state.error, state.setupChoice, state.unsupportedPlatform])

  useEffect(() => {
    $firstRunSetupVisible.set(shouldShow)

    return () => $firstRunSetupVisible.set(false)
  }, [shouldShow])

  if (!shouldShow) {
    return null
  }

  if (remoteOpen) {
    return <FirstRunRemoteSetup onBack={() => setRemoteOpen(false)} />
  }

  if (state.setupChoice) {
    const localPres = localCardPresentation(state.setupChoice.local)

    return (
      <div aria-modal="true" className="aro-setup-surface z-(--z-setup)" role="dialog">
        <SetupFrame
          description={localPres.showInstallTo ? copy.setupChoiceDesc : copy.setupChoiceDescLocal}
          hero={
            <div className="aro-first-run-hero">
              <AroFillMark size={88} value={0} />
            </div>
          }
          stage="runtime"
          title={copy.setupChoiceTitle}
        >
          <div className="aro-setup-actions">
            <Button
              className="aro-setup-primary"
              disabled={localStarting}
              onClick={() => void startLocal()}
              type="button"
            >
              {localStarting ? <Loader2 className="size-4 animate-spin" /> : null}
              {copy[localPres.title]}
            </Button>
            <button className="aro-setup-back" onClick={() => setRemoteOpen(true)} type="button">
              {copy.connectElsewhere}
            </button>
          </div>
          {localStartError ? (
            <p className="aro-first-run-error" role="alert">
              {localStartError}
            </p>
          ) : null}
        </SetupFrame>
      </div>
    )
  }

  // Unsupported-platform branch: macOS/Linux packaged builds hit this when
  // there's no Hermes Agent installed yet and we can't drive install.sh
  // (no stage protocol equivalent yet). Show a copy-paste install command
  // and the docs URL; user runs it from Terminal and relaunches the app.
  if (state.unsupportedPlatform) {
    const ups = state.unsupportedPlatform
    const platformLabel = ups.platform === 'darwin' ? 'macOS' : ups.platform === 'linux' ? 'Linux' : ups.platform

    return (
      <div aria-modal="true" className="aro-setup-surface z-(--z-setup)" role="dialog">
        <SetupFrame description={copy.unsupportedDesc(platformLabel)} stage="runtime" title={copy.oneTimeTitle}>
          <div className="mt-4">
            <div className="mb-1.5 text-aro-xs font-medium text-muted-foreground">{copy.installCommand}</div>
            <pre className="overflow-x-auto rounded-control border border-(--stroke-nous) px-3 py-2.5 font-mono text-aro-xs">
              <code>{ups.installCommand}</code>
            </pre>
            <div className="mt-2 flex items-center gap-2">
              <Button
                onClick={() => {
                  void navigator.clipboard?.writeText(ups.installCommand).catch(() => { })
                }}
                size="sm"
                variant="secondary"
              >
                {copy.copyCommand}
              </Button>
              <Button
                onClick={() => {
                  window.hermesDesktop?.openExternal?.(ups.docsUrl)
                }}
                size="sm"
                variant="ghost"
              >
                {copy.viewDocs}
              </Button>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between pt-2">
            <span className="text-aro-xs text-muted-foreground">
              {copy.installTo} <code className="font-mono text-(--ui-text-secondary)">{ups.activeRoot}</code>
            </span>
            <div className="flex items-center gap-2">
              <Button onClick={() => setRemoteOpen(true)} size="sm" variant="secondary">
                <Globe className="size-4" />
                {copy.connectExistingShort}
              </Button>
              <Button onClick={() => window.location.reload()} size="sm" variant="default">
                {copy.retryAfterRun}
              </Button>
            </div>
          </div>
        </SetupFrame>
      </div>
    )
  }

  const stages = state.manifest?.stages || []
  const currentStage = stages.find(st => state.stages[st.name]?.state === 'running')?.name

  const completedCount = stages.filter(
    st => state.stages[st.name]?.state === 'succeeded' || state.stages[st.name]?.state === 'skipped'
  ).length

  const totalCount = stages.length
  const failed = Boolean(state.error)
  // Main writes a plain lead sentence and keeps the raw installer error after
  // "Details:" (electron/bootstrap-failure-copy.ts).
  const [failureLead, failureDetail] = splitFailureDetails(state.error)
  // The running stage counts as half done so the fill moves during long stages.
  const progressUnits = completedCount + (!failed && currentStage ? 0.5 : 0)
  const progress = totalCount > 0 ? progressUnits / totalCount : 0
  const percent = Math.round(progress * 100)
  const phases: Record<string, string> = copy.phases
  const phase = (currentStage && phases[currentStage]) || copy.phases.default

  const logText = () => {
    const text = state.log.map(entry => (entry.stage ? `[${entry.stage}] ${entry.line}` : entry.line)).join('\n')

    return state.error ? `Error: ${state.error}\n\n${text}` : text
  }

  return (
    <div aria-modal="true" className="aro-setup-surface z-(--z-setup)" role="dialog">
      <SetupFrame
        description={failed ? failureLead || copy.failedDesc : phase}
        hero={
          <div className="aro-first-run-hero" data-failed={failed || undefined}>
              <AroFillMark failed={failed} size={88} value={failed ? 0 : progress} />
              {failed ? null : (
                <span className="aro-first-run-percent">
                  {percent}
                  <small>%</small>
                </span>
              )}
            </div>
        }
        stage="runtime"
        title={failed ? copy.failedTitle : copy.settingUpTitle}
      >

        {failed ? (
          <div className="aro-setup-actions">
            <Button
              className="aro-setup-primary"
              onClick={async () => {
                // Clear main's latched failure, then reload straight back into
                // the install instead of the welcome screen.
                sessionStorage.setItem(AUTO_INSTALL_KEY, '1')

                try {
                  await window.hermesDesktop?.resetBootstrap?.()
                } catch {
                  // best effort: the reload re-runs setup either way
                }

                window.location.reload()
              }}
              type="button"
            >
              {copy.tryAgain}
            </Button>
          </div>
        ) : (
          <div
            aria-label={copy.settingUpTitle}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={percent}
            className="aro-first-run-track"
            role="progressbar"
          >
            <span style={{ transform: `scaleX(${progress})` }} />
          </div>
        )}

        <details className="aro-first-run-details" onToggle={event => setLogOpen(event.currentTarget.open)} open={logOpen}>
          <summary className="aro-setup-disclosure">{logOpen ? copy.hideOutput : copy.showOutput}</summary>
          {failureDetail ? <p className="aro-first-run-detail-line">{failureDetail}</p> : null}
          <LogView className="aro-first-run-log">
            {state.log.length === 0 ? (
              <div>{copy.noOutput}</div>
            ) : (
              <>
                {state.log.map((entry, i) =>
                  isSetupLogLineShown(entry.line) ? (
                    <div className={cn(entry.stream === 'stderr' && 'text-muted-foreground')} key={i}>
                      {entry.line}
                    </div>
                  ) : null
                )}
                <div ref={logEndRef} />
              </>
            )}
          </LogView>
          <div className="aro-first-run-detail-actions">
            <button
              className="aro-setup-back"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(logText())
                  setCopied(true)
                  window.setTimeout(() => setCopied(false), 1500)
                } catch {
                  // some environments forbid clipboard writes
                }
              }}
              type="button"
            >
              {copied ? copy.copiedOutput : copy.copyOutput}
            </button>
            <button
              className="aro-setup-back"
              onClick={() => void window.hermesDesktop?.revealLogs?.().catch(() => undefined)}
              type="button"
            >
              {copy.openLogs}
            </button>
            {state.active && !failed ? (
              <button
                className="aro-setup-back"
                disabled={cancelling}
                onClick={async () => {
                  setCancelling(true)

                  try {
                    await window.hermesDesktop?.cancelBootstrap?.()
                  } catch {
                    // the failed/cancelled event surfaces the result
                  }
                }}
                type="button"
              >
                {cancelling ? copy.cancelling : copy.cancelInstall}
              </button>
            ) : null}
          </div>
        </details>
      </SetupFrame>
    </div>
  )
}
