/**
 * Diagnostics page (Settings > More settings > OLYQA tools and diagnostics).
 *
 * Quick checks use renderer-visible signals only (adapters/doctor.ts); anything
 * the renderer cannot verify stays "Not checked". The full check runs the real
 * backend doctor (/api/ops/doctor) and shows its output until it finishes.
 */

import { useStore } from '@nanostores/react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { adapters } from '@/adapters'
import type { DoctorCheck } from '@/adapters/doctor'
import { getActionStatus, runDoctor } from '@/api/system'
import { PageHeader } from '@/components/ui/layout'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { $gatewayState } from '@/store/session'

import { IconCheck, IconHelp, IconRefresh, IconWarning } from './Icons'
import { Button } from './ui'

const POLL_MS = 1000
const POLL_LIMIT = 180

function StatusMark({ state }: { state: DoctorCheck['state'] }) {
  if (state === 'ok') {
    return <IconCheck className="text-aro-ink-2" size={14} />
  }

  if (state === 'warn') {
    return <IconWarning className="text-aro-amber" size={14} />
  }

  return <IconHelp className="text-aro-ink-4" size={14} />
}

export function AroDoctorPage() {
  const { t } = useI18n()
  const copy = t.aroDoctor
  const gatewayState = useStore($gatewayState)
  const [checks, setChecks] = useState<DoctorCheck[]>([])
  const [sweeping, setSweeping] = useState(false)
  const [running, setRunning] = useState(false)
  const [lines, setLines] = useState<string[]>([])
  const [exitCode, setExitCode] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Set on unmount so a running full check stops polling.
  const stopped = useRef(false)

  useEffect(
    () => () => {
      stopped.current = true
    },
    []
  )

  const sweep = useCallback(async () => {
    setSweeping(true)

    try {
      setChecks(await adapters.doctor.sweep())
    } finally {
      setSweeping(false)
    }
  }, [])

  // Re-check whenever the connection changes, so the rows stay live.
  useEffect(() => {
    void sweep()
  }, [sweep, gatewayState])

  const runFull = useCallback(async () => {
    stopped.current = false
    setRunning(true)
    setError(null)
    setLines([])
    setExitCode(null)

    try {
      const started = await runDoctor()
      const name = started?.name || 'doctor'

      for (let i = 0; i < POLL_LIMIT && !stopped.current; i++) {
        const status = await getActionStatus(name, 200)
        setLines(status?.lines ?? [])

        if (!status?.running) {
          setExitCode(status?.exit_code ?? null)

          break
        }

        await new Promise(resolve => setTimeout(resolve, POLL_MS))
      }
    } catch (err) {
      setError(copy.failed(err instanceof Error ? err.message : String(err)))
    } finally {
      setRunning(false)
    }
  }, [copy])

  const labelFor = (check: DoctorCheck) =>
    check.id === 'runtime' ? copy.runtime : check.id === 'providers' ? copy.provider : copy.workspace

  const detailFor = (check: DoctorCheck) => {
    if (check.id === 'runtime') {
      return check.state === 'ok'
        ? copy.runtimeOk
        : gatewayState === 'connecting'
          ? copy.runtimeConnecting
          : copy.runtimeDown
    }

    if (check.id === 'providers') {
      return copy.providerUnknown
    }

    return check.state === 'ok' ? check.detail.replace(/^Folder attached: /, '') : copy.workspaceNone
  }

  const statusFor = (check: DoctorCheck) =>
    check.state === 'ok' ? copy.statusOk : check.state === 'warn' ? copy.statusWarn : copy.statusUnknown

  const connected = gatewayState === 'open'

  return (
    <div
      className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-aro-bg text-aro-ink select-text"
      data-slot="workspace-page"
    >
      <div className="mx-auto w-full max-w-3xl px-6 pt-6">
        <PageHeader
          actions={
            <Button disabled={sweeping} icon={IconRefresh} onClick={() => void sweep()} size="sm" variant="secondary">
              {sweeping ? copy.checking : copy.checkAgain}
            </Button>
          }
          description={copy.description}
          title={copy.title}
        />
      </div>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        <section
          aria-label={copy.quickChecks}
          className="divide-y divide-aro-line-soft rounded-panel border border-aro-line-soft"
        >
          {checks.map(check => (
            <div className="flex items-center gap-3 px-4 py-3" data-testid={`doctor-check-${check.id}`} key={check.id}>
              <span className="flex size-4 shrink-0 items-center justify-center">
                <StatusMark state={check.state} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-aro-sm leading-5 text-aro-ink">{labelFor(check)}</p>
                <p className="truncate text-aro-xs leading-4 text-aro-ink-3">{detailFor(check)}</p>
              </div>
              <span
                className={cn('shrink-0 text-aro-xs', check.state === 'warn' ? 'text-aro-amber' : 'text-aro-ink-4')}
              >
                {statusFor(check)}
              </span>
            </div>
          ))}
        </section>

        <section aria-label={copy.fullCheck} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-aro-sm font-medium text-aro-ink">{copy.fullCheck}</h2>
              <p className="text-aro-xs text-aro-ink-3">{connected ? copy.fullCheckBody : copy.needsConnection}</p>
            </div>
            <Button disabled={running || !connected} onClick={() => void runFull()} size="sm" variant="primary">
              {running ? copy.running : copy.runFullCheck}
            </Button>
          </div>

          {error && (
            <p className="text-aro-xs text-aro-rose-fg" role="alert">
              {error}
            </p>
          )}

          {(lines.length > 0 || exitCode !== null) && (
            <div className="rounded-panel border border-aro-line-soft">
              <div className="flex items-center justify-between border-b border-aro-line-soft px-3 py-2 text-aro-xs text-aro-ink-3">
                <span>{copy.output}</span>
                {exitCode !== null && <span>{exitCode === 0 ? copy.finished : copy.exitCode(exitCode)}</span>}
              </div>
              <pre
                aria-label={copy.output}
                className="max-h-72 overflow-y-auto p-3 font-aro-mono text-aro-xs leading-relaxed text-aro-ink-2"
              >
                {lines.join('\n')}
              </pre>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
