import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { $aroRuntimeStatus } from '@/adapters/runtime'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import {
  prepareSkillHubMutation,
  previewSkillHub,
  type ProfileScope,
  profileScopeKey,
  scanSkillHub,
  type SkillHubMutationPlan
} from '@/hermes'
import { useI18n } from '@/i18n'
import { queryClient } from '@/lib/query-client'
import { useStoreSelector } from '@/lib/use-session-slice'
import {
  $hubActions,
  cancelQueuedHubSkill,
  HubActionCancelledError,
  HubActionScopeChangedError,
  installHubSkill,
  notifyHubActionFailed,
  runConfirmedHubMutation
} from '@/store/hub-actions'
import { notify, notifyError } from '@/store/notifications'
import { $activeGatewayProfile } from '@/store/profile'
import type { SkillHubInstalledEntry } from '@/types/hermes'

import { SkillText } from './skill-detail'

interface HubSkillRef {
  identifier: string
  title: string
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const scanKey = (identifier: string, profile: ProfileScope) =>
  ['skills-hub-native-scan', profileScopeKey(profile), identifier] as const

/** The bundled runtime (no HTTP backend, no remote pin): it changes hub skills
 *  one at a time through a reviewed plan, never in bulk. */
export function useNativeLocalHub(profile: ProfileScope): boolean {
  const runtime = useStore($aroRuntimeStatus)

  const remote =
    typeof profile === 'object' && profile !== null && Boolean(profile.connectionId && profile.connectionId !== 'local')

  return runtime.transport === 'aro-direct-stdio' && !remote
}

/** One click: scan, then install only if the scan allows this exact skill.
 *  Anything else stops and hands the skill to `onBlocked`, which shows why. */
export function useAddHubSkill(profile: ProfileScope, onBlocked: (skill: HubSkillRef) => void) {
  const { t } = useI18n()
  const inFlight = useRef(new Set<string>())
  const [scanning, setScanning] = useState<ReadonlySet<string>>(new Set())

  const running = useStoreSelector($hubActions, actions =>
    Object.keys(actions)
      .filter(key => actions[key]?.running)
      .sort()
      .join('|')
  )

  const add = async (skill: HubSkillRef) => {
    const { identifier, title } = skill

    if (inFlight.current.has(identifier) || $hubActions.get()[identifier]?.running) {
      return
    }

    const owner = $activeGatewayProfile.get()
    inFlight.current.add(identifier)
    setScanning(new Set(inFlight.current))

    try {
      const scan = await queryClient
        .fetchQuery({
          queryKey: scanKey(identifier, profile),
          queryFn: () => scanSkillHub(identifier, profile),
          retry: false,
          staleTime: 0
        })
        .catch(() => null)

      // A scan made for one profile never authorizes an install after a switch.
      if ($activeGatewayProfile.get() !== owner) {
        return
      }

      if (scan?.identifier !== identifier || scan.policy !== 'allow') {
        onBlocked(skill)

        return
      }

      await installHubSkill(identifier, profile)
      notify({ kind: 'success', title: t.pluginsPage.added(title), message: '' })
    } catch (err) {
      notifyHubActionFailed(err, t.skills.hub.actionFailed, title, profile)
    } finally {
      inFlight.current.delete(identifier)
      setScanning(new Set(inFlight.current))
    }
  }

  return { add, isAdding: (identifier: string) => scanning.has(identifier) || running.split('|').includes(identifier) }
}

/** The last security check for a skill, and its instructions. */
export function HubSkillReview({ identifier, profile }: { identifier: string; profile: ProfileScope }) {
  const { t } = useI18n()
  const copy = t.pluginsPage

  // Filled by useAddHubSkill; opening a skill never downloads and scans it by itself.
  const { data: scan, error: scanError } = useQuery({
    enabled: false,
    queryKey: scanKey(identifier, profile),
    queryFn: () => scanSkillHub(identifier, profile)
  })

  const preview = useQuery({
    queryKey: ['skills-hub-native-preview', profileScopeKey(profile), identifier],
    queryFn: () => previewSkillHub(identifier, profile),
    retry: false,
    staleTime: 5 * 60_000
  })

  const failed = scanError ? errorText(scanError) : null
  const passed = scan?.identifier === identifier && scan.policy === 'allow'

  return (
    <>
      {scan || failed ? (
        <div
          className="rounded-panel border border-(--ui-stroke-tertiary) p-3 text-aro-xs"
          role={passed ? undefined : 'alert'}
        >
          <p className="font-medium">
            {passed ? copy.securityPassed : failed ? copy.securityFailed : copy.securityBlocked}
          </p>
          <p className="mt-1 wrap-anywhere text-(--ui-text-tertiary)">
            {failed ?? (scan?.policy_reason || scan?.summary)}
          </p>
          {scan && scan.findings.length > 0 ? (
            <ul className="mt-1 grid gap-1">
              {scan.findings.slice(0, 6).map((finding, index) => (
                <li className="wrap-anywhere text-destructive" key={`${finding.file}-${finding.line}-${index}`}>
                  {finding.severity}: {finding.description}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {preview.isError ? (
        <p className="text-aro-xs wrap-anywhere text-destructive">{errorText(preview.error)}</p>
      ) : (
        <SkillText loading={preview.isLoading} markdown={preview.data?.skill_md} />
      )}
    </>
  )
}

/** Stop an install that is still waiting its turn. */
export function CancelHubInstall({ identifier, profile }: { identifier: string; profile: ProfileScope }) {
  const { t } = useI18n()
  const nativeLocal = useNativeLocalHub(profile)
  const action = useStoreSelector($hubActions, actions => actions[identifier])

  if (!nativeLocal || !action?.running || !action.actionName) {
    return null
  }

  return (
    <Tip label={t.aroHub.cancelTitle}>
      <Button
        onClick={() =>
          void cancelQueuedHubSkill(identifier, profile).catch(err => notifyError(err, t.pluginsPage.cancelFailed))
        }
        size="sm"
        variant="ghost"
      >
        {t.common.cancel}
      </Button>
    </Tip>
  )
}

/** Update or archive one hub skill: prepare a plan, show it, and change files
 *  only after a separate confirmation of that exact plan. */
export function HubSkillChanges({
  entry,
  identifier,
  onChanged,
  profile,
  title
}: HubSkillRef & { entry: SkillHubInstalledEntry; onChanged: () => void; profile: ProfileScope }) {
  const { t } = useI18n()
  const copy = t.pluginsPage
  const nativeLocal = useNativeLocalHub(profile)
  const [plan, setPlan] = useState<null | SkillHubMutationPlan>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<null | string>(null)

  if (!nativeLocal) {
    return null
  }

  const review = async (kind: 'uninstall' | 'update') => {
    setPlan(null)
    setError(null)
    setBusy(true)

    try {
      const next = await prepareSkillHubMutation(kind, entry.name || title, profile)

      if (
        next.identifier !== identifier ||
        next.kind !== kind ||
        next.local_edits !== false ||
        next.requires_confirmation !== true
      ) {
        throw new Error(copy.planMismatch)
      }

      setPlan(next)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const commit = async (confirmed: SkillHubMutationPlan) => {
    setPlan(null) // One-time confirmation, even when the RPC fails.

    if (Date.now() / 1000 >= confirmed.expires_at) {
      setError(copy.planExpired)

      return
    }

    setError(null)
    setBusy(true)

    try {
      await runConfirmedHubMutation(confirmed.identifier, confirmed.kind, confirmed.token, profile)
      notify({
        kind: 'success',
        title: confirmed.kind === 'uninstall' ? copy.removed(title) : copy.updated(title),
        message: copy.recoveryKept
      })
      onChanged()
    } catch (err) {
      if (!(err instanceof HubActionCancelledError || err instanceof HubActionScopeChangedError)) {
        setError(errorText(err))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-2 text-aro-xs">
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => void review('update')} size="xs" variant="outline">
          {t.aroHub.reviewUpdate}
        </Button>
        <Button disabled={busy} onClick={() => void review('uninstall')} size="xs" variant="outline">
          {t.aroHub.reviewRemoval}
        </Button>
      </div>
      {error ? (
        <p className="wrap-anywhere text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {plan ? (
        <div className="grid gap-1 rounded-panel border border-(--ui-stroke-secondary) p-3">
          <p className="font-medium">
            {plan.kind === 'uninstall' ? copy.confirmRemoveTitle(title) : copy.confirmUpdateTitle(title)}
          </p>
          <p className="wrap-anywhere text-(--ui-text-tertiary)">
            {plan.identifier} {plan.current_hash}
          </p>
          <p className="text-(--ui-text-tertiary)">{copy.confirmBody}</p>
          <div className="mt-1 flex gap-2">
            <Button
              onClick={() => void commit(plan)}
              size="xs"
              variant={plan.kind === 'uninstall' ? 'destructive' : 'default'}
            >
              {plan.kind === 'uninstall' ? copy.confirmRemove : copy.confirmUpdate}
            </Button>
            <Button onClick={() => setPlan(null)} size="xs" variant="ghost">
              {copy.keep}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
