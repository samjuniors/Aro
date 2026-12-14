import { useIsMutating, useQuery } from '@tanstack/react-query'
import { type ReactElement, useEffect, useRef } from 'react'

import { isActiveStatus } from '@/app/settings/local-models-actions'
import { LocalModelsOwnerProvider, useScopedLocalModelsOwner } from '@/app/settings/local-models-owner'
import { LocalModelsQuickstart } from '@/app/settings/local-models-quickstart'
import { Button } from '@/components/ui/button'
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
  /** Back to the welcome choices. */
  onBack: () => void
  /** The full local models page in Settings ("Let me choose", or no automatic pick fits). */
  onChooseInSettings: () => void
  /** The quickstart this screen started finished: a local model is installed and set as default. */
  onReady: () => void
}

/**
 * "Run on this computer" from the welcome window: the same one-click local
 * model setup as Settings, without leaving onboarding. When the setup the user
 * watched here finishes, onReady takes them on to a working chat.
 */
export function OnboardingLocalSetup(props: OnboardingLocalSetupProps): ReactElement {
  const owner: LocalModelsOwner = useLocalModelsOwner()

  return (
    <LocalModelsOwnerProvider key={JSON.stringify(localModelsKey(owner))} value={owner}>
      <ScopedLocalSetup {...props} />
    </LocalModelsOwnerProvider>
  )
}

function ScopedLocalSetup({ onBack, onChooseInSettings, onReady }: OnboardingLocalSetupProps): ReactElement {
  const { t } = useI18n()
  const owner: LocalModelsOwner = useScopedLocalModelsOwner()
  const installStarting: boolean = useIsMutating({ mutationKey: localModelsKey(owner, 'install') }) > 0
  const { data: status } = useLocalModelsStatus(owner)
  const { data: catalog, isError: catalogFailed } = useQuery(localModelsCatalogOptions(owner))

  const jobs: readonly LocalRuntimeJob[] = useLocalRuntimeJobs(
    owner,
    (value: readonly LocalRuntimeJob[]): readonly LocalRuntimeJob[] => value
  )

  // Same event detection as the Settings pane: only a quickstart this mount
  // saw running counts, so a finished job from an earlier session never
  // skips the user past this screen.
  const seenQuickstarts = useRef(new Set<string>())

  useEffect(() => {
    const seen = seenQuickstarts.current

    for (const job of jobs) {
      if (job.kind !== 'quickstart') {
        continue
      }

      if (job.status === 'running') {
        seen.add(job.job_id)
      } else if (job.status === 'done' && seen.has(job.job_id)) {
        seen.delete(job.job_id)
        onReady()
      }
    }
  }, [jobs, onReady])

  const back = (
    <button className="aro-setup-back" onClick={onBack} type="button">
      {t.common.back}
    </button>
  )

  // The catalog query doesn't retry: a failed check hands over to Settings
  // instead of leaving the welcome on "Checking…".
  if (catalogFailed) {
    return (
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">{t.onboarding.localSetupFailed}</p>
        <div className="aro-setup-actions">
          <Button className="aro-setup-primary" onClick={onChooseInSettings}>
            {t.onboarding.localSetupOpenSettings}
          </Button>
          {back}
        </div>
      </div>
    )
  }

  if (!status || !catalog) {
    return (
      <div className="grid gap-4">
        <Status>{t.onboarding.localSetupChecking}</Status>
        <div className="aro-setup-actions">{back}</div>
      </div>
    )
  }

  const qJob = jobs.find(j => j.kind === 'quickstart' && isActiveStatus(j.status)) ?? null
  const lastError = jobs.find(j => j.status === 'error')
  const heroModel = catalog.find(c => c.recommended && c.fits) ?? null

  // Work the one-click card can't show (an engine install or a model download
  // already under way, or a failed engine install) lives on the full page.
  const busyElsewhere =
    installStarting ||
    jobs.some(
      j =>
        ((j.kind === 'runtime-install' || j.kind === 'model-download') && isActiveStatus(j.status)) ||
        (j.kind === 'runtime-install' && j.status === 'error')
    )

  if (!qJob && (busyElsewhere || !heroModel)) {
    return (
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          {heroModel ? t.onboarding.localSetupBusy : t.onboarding.localSetupNoPick}
        </p>
        <div className="aro-setup-actions">
          <Button className="aro-setup-primary" onClick={onChooseInSettings}>
            {t.onboarding.localSetupOpenSettings}
          </Button>
          {back}
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      <LocalModelsQuickstart
        embedded
        heroModel={heroModel}
        job={qJob}
        lastError={lastError}
        onConfigure={onChooseInSettings}
      />
      {qJob ? null : <div className="aro-setup-actions">{back}</div>}
    </div>
  )
}
