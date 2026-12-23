import { useQuery } from '@tanstack/react-query'
import { type ReactElement, useCallback, useEffect, useRef, useState } from 'react'

import { NEW_CHAT_ROUTE } from '@/app/routes'
import { isActiveStatus } from '@/app/settings/local-models-actions'
import { LocalModelsOwnerProvider, useScopedLocalModelsOwner } from '@/app/settings/local-models-owner'
import { LocalModelsQuickstart } from '@/app/settings/local-models-quickstart'
import { useI18n } from '@/i18n'
import {
  localModelsCatalogOptions,
  localModelsKey,
  type LocalModelsOwner,
  useLocalModelsOwner,
  useLocalModelsStatus,
  useLocalRuntimeJobs
} from '@/store/local-runtime-jobs'
import type { LocalRuntimeJob } from '@/types/hermes'

import { Status } from './flow'

export interface OnboardingLocalSetupProps {
  /** Leave onboarding (first-run dismiss or manual close). */
  onFinish: () => void
  /** The full Local models settings pane, for anything the one-click path can't do. */
  onOpenSettings: () => void
  onBack: () => void
}

/**
 * "Run on this computer" inside the welcome window: the same one-click
 * quickstart as Settings → Providers → Local, ending in a new chat instead of a
 * settings page. Anything it cannot handle (nothing recommended fits, a model
 * is already installed, another download is running) hands over to the full
 * settings pane, which owns those controls.
 */
export function OnboardingLocalSetup(props: OnboardingLocalSetupProps): ReactElement {
  const owner: LocalModelsOwner = useLocalModelsOwner()

  return (
    <LocalModelsOwnerProvider key={JSON.stringify(localModelsKey(owner))} value={owner}>
      <ScopedOnboardingLocalSetup {...props} />
    </LocalModelsOwnerProvider>
  )
}

function ScopedOnboardingLocalSetup({ onBack, onFinish, onOpenSettings }: OnboardingLocalSetupProps): ReactElement {
  const { t } = useI18n()
  const owner: LocalModelsOwner = useScopedLocalModelsOwner()
  const { data: status, isError: statusFailed } = useLocalModelsStatus(owner)
  const { data: catalog, isError: catalogFailed } = useQuery(localModelsCatalogOptions(owner))

  const jobs: readonly LocalRuntimeJob[] = useLocalRuntimeJobs(
    owner,
    (value: readonly LocalRuntimeJob[]): readonly LocalRuntimeJob[] => value
  )

  const seen = useRef(new Set<string>())
  // Set once the user starts the quickstart here: from then on this screen ends
  // in a new chat, never a hand-over, even when status reports the model first.
  const [started, setStarted] = useState(false)
  const latestJobs = useRef(jobs)
  latestJobs.current = jobs
  const qJob = jobs.find(j => j.kind === 'quickstart' && isActiveStatus(j.status)) ?? null
  const heroModel = catalog?.find(c => c.recommended && c.fits) ?? null

  const needsSetup = status ? !status.runtime_installed || status.models.length === 0 : true

  const otherActiveJob = jobs.some(
    j => (j.kind === 'runtime-install' || j.kind === 'model-download') && isActiveStatus(j.status)
  )

  // Only a quickstart this window saw running may end onboarding: a 'done'
  // already in the job list on mount is history, not this user's action.
  const finish = useCallback(() => {
    onFinish()
    window.location.hash = `#${NEW_CHAT_ROUTE}`
  }, [onFinish])

  useEffect(() => {
    for (const j of jobs) {
      if (j.kind !== 'quickstart') {
        continue
      }

      if (j.status === 'running') {
        seen.current.add(j.job_id)
      } else if (j.status === 'done' && seen.current.has(j.job_id)) {
        seen.current.delete(j.job_id)
        finish()
      }
    }
  }, [jobs, finish])

  // The quickstart response names its job, so one that is done before any poll
  // sees it running (runtime and model already on disk) still finishes here.
  const noteStarted = useCallback(
    (jobId: string) => {
      if (latestJobs.current.some(j => j.job_id === jobId && j.status === 'done')) {
        finish()
      } else {
        seen.current.add(jobId)
      }
    },
    [finish]
  )

  // The catalog query doesn't retry, so a failed check hands over to Settings
  // instead of leaving the welcome on its loading line.
  const checkFailed = statusFailed || catalogFailed

  const handOver =
    !started && !qJob && (checkFailed || (status && catalog && (!needsSetup || !heroModel || otherActiveJob)))

  useEffect(() => {
    // Fires once: handOver only turns true once and onOpenSettings is a stable callback.
    if (handOver) {
      onOpenSettings()
    }
  }, [handOver, onOpenSettings])

  if (!status || !catalog || handOver) {
    return <Status>{t.common.loading}</Status>
  }

  return (
    <div className="aro-setup-local">
      <LocalModelsQuickstart
        embedded
        heroModel={heroModel}
        job={qJob}
        lastError={jobs.find(j => j.status === 'error')}
        onConfigure={onOpenSettings}
        onStarted={jobId => {
          setStarted(true)
          noteStarted(jobId)
        }}
      />
      {!qJob ? (
        <div className="aro-setup-actions">
          <button className="aro-setup-back" onClick={onBack} type="button">
            {t.common.back}
          </button>
        </div>
      ) : null}
    </div>
  )
}
