import { useQuery } from '@tanstack/react-query'
import { type ReactElement, useEffect, useRef } from 'react'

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
  const { data: status } = useLocalModelsStatus(owner)
  const { data: catalog } = useQuery(localModelsCatalogOptions(owner))

  const jobs: readonly LocalRuntimeJob[] = useLocalRuntimeJobs(
    owner,
    (value: readonly LocalRuntimeJob[]): readonly LocalRuntimeJob[] => value
  )

  const seen = useRef(new Set<string>())
  const qJob = jobs.find(j => j.kind === 'quickstart' && isActiveStatus(j.status)) ?? null
  const heroModel = catalog?.find(c => c.recommended && c.fits) ?? null

  const needsSetup = status ? !status.runtime_installed || status.models.length === 0 : true

  const otherActiveJob = jobs.some(
    j => (j.kind === 'runtime-install' || j.kind === 'model-download') && isActiveStatus(j.status)
  )

  // Only a quickstart this window saw running may end onboarding: a 'done'
  // already in the job list on mount is history, not this user's action.
  useEffect(() => {
    for (const j of jobs) {
      if (j.kind !== 'quickstart') {
        continue
      }

      if (j.status === 'running') {
        seen.current.add(j.job_id)
      } else if (j.status === 'done' && seen.current.has(j.job_id)) {
        seen.current.delete(j.job_id)
        onFinish()
        window.location.hash = `#${NEW_CHAT_ROUTE}`
      }
    }
  }, [jobs, onFinish])

  const handOver = !qJob && status && catalog && (!needsSetup || !heroModel || otherActiveJob)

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
