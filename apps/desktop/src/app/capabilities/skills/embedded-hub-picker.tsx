import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { memo, type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'

import { $aroRuntimeStatus } from '@/adapters/runtime'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tip } from '@/components/ui/tooltip'
import {
  getOfficialSkills,
  getSkillHubSources,
  prepareSkillHubMutation,
  previewSkillHub,
  type ProfileScope,
  profileScopeKey,
  scanSkillHub,
  searchSkillsHub,
  type SkillHubMutationPlan
} from '@/hermes'
import { useI18n } from '@/i18n'
import { Loader2 } from '@/lib/icons'
import { useStoreSelector } from '@/lib/use-session-slice'
import { cn } from '@/lib/utils'
import {
  $hubActions,
  cancelQueuedHubSkill,
  HubActionCancelledError,
  HubActionScopeChangedError,
  installHubSkill,
  notifyHubActionFailed,
  runConfirmedHubMutation,
  UPDATE_ALL_KEY,
  updateHubSkills
} from '@/store/hub-actions'
import { notify, notifyError } from '@/store/notifications'
import { $paneHeightOverride, setPaneHeightOverride } from '@/store/panes'
import type { SkillHubResult } from '@/types/hermes'

// Native Skills Hub: no hosted docs iframe, cross-origin messages or
// required Nous account. Every request retains the backend/profile scope.
const HUB_PANE_ID = 'capabilities-hub'
const HUB_DEFAULT_PX = 380
const HUB_MIN_PX = 120
const HUB_MAX_VH = 0.75
const HUB_COLLAPSED_PX = 4
const HUB_LIST_RESERVED_PX = 176

interface EmbeddedHubPickerProps {
  hidden?: boolean
  installedNames: ReadonlySet<string>
  profile?: ProfileScope
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error || 'Skills Hub request failed')
}

/** The Skills Hub browser uses the same native REST contracts on direct stdio,
 *  on legacy local HTTP and on explicitly selected remote backends. The scanner
 *  must allow the exact identifier before installation becomes clickable. */
export const EmbeddedHubPicker = memo(function EmbeddedHubPicker({
  hidden = false,
  installedNames,
  profile
}: EmbeddedHubPickerProps) {
  const { t } = useI18n()
  const h = t.skills.hub
  const heightOverride = useStore($paneHeightOverride(HUB_PANE_ID))
  const height = heightOverride ?? HUB_DEFAULT_PX
  const open = height > HUB_COLLAPSED_PX
  const scopeKey = profileScopeKey(profile)
  const enabled = open && !hidden
  const sectionRef = useRef<HTMLElement>(null)
  const [dragging, setDragging] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [debouncedText, setDebouncedText] = useState('')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [scanId, setScanId] = useState<string | null>(null)
  const [scanNonce, setScanNonce] = useState(0)
  const [mutationPlan, setMutationPlan] = useState<SkillHubMutationPlan | null>(null)
  const [mutationBusy, setMutationBusy] = useState(false)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const updating = useStoreSelector($hubActions, actions => actions[UPDATE_ALL_KEY]?.running ?? false)

  const actionKey = useStoreSelector($hubActions, actions =>
    Object.keys(actions)
      .filter(key => actions[key]?.running)
      .sort()
      .join('|')
  )

  const inFlight = useMemo(() => new Set(actionKey.split('|').filter(Boolean)), [actionKey])
  const selectedAction = useStoreSelector($hubActions, actions => (selectedId ? actions[selectedId] : undefined))
  const runtime = useStore($aroRuntimeStatus)

  const remoteOverride =
    typeof profile === 'object' && profile !== null && Boolean(profile.connectionId && profile.connectionId !== 'local')

  const nativeLocal = runtime.transport === 'aro-direct-stdio' && !remoteOverride

  // A completed scan on profile A must never authorize installation in B.
  useEffect(() => {
    setSelectedId(null)
    setScanId(null)
    setScanNonce(0)
    setMutationPlan(null)
    setMutationError(null)
    setSourceFilter('all')
  }, [scopeKey])

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedText(searchText.trim()), 350)

    return () => window.clearTimeout(handle)
  }, [searchText])

  const sourcesQuery = useQuery({
    queryKey: ['skills-hub-sources', scopeKey],
    queryFn: () => getSkillHubSources(profile),
    staleTime: 60_000,
    enabled,
    retry: false
  })

  const officialQuery = useQuery({
    queryKey: ['official-skills', scopeKey],
    queryFn: () => getOfficialSkills(profile),
    staleTime: 60_000,
    enabled,
    retry: false
  })

  const searchQuery = useQuery({
    queryKey: ['skills-hub-native-search', scopeKey, debouncedText, sourceFilter],
    queryFn: () => searchSkillsHub(debouncedText, sourceFilter, 35, profile),
    enabled: enabled && debouncedText.length > 0,
    staleTime: 30_000,
    retry: false
  })

  const rows = useMemo<SkillHubResult[]>(() => {
    if (debouncedText) {
      return searchQuery.data?.results ?? []
    }

    if (sourceFilter !== 'all' && sourceFilter !== 'official') {
      return []
    }

    const installedHub: SkillHubResult[] = Object.entries(sourcesQuery.data?.installed ?? {}).map(
      ([identifier, entry]) => ({
        identifier,
        name: entry.name || identifier.split('/').pop() || identifier,
        description: 'Installed from a Skills Hub source',
        source: identifier.split('/')[0],
        trust_level: entry.trust_level || 'community',
        repo: null,
        tags: []
      })
    )

    const bundled: SkillHubResult[] = (officialQuery.data?.skills ?? [])
      .filter(item => !item.installed)
      .map(item => ({
        identifier: item.identifier,
        name: item.name,
        description: item.description,
        tags: item.tags,
        source: 'official',
        trust_level: 'builtin',
        repo: null
      }))

    const seen = new Set<string>()

    return [...installedHub, ...bundled, ...(sourcesQuery.data?.featured ?? [])]
      .filter(item => {
        if (seen.has(item.identifier)) {
          return false
        }
        seen.add(item.identifier)

        return true
      })
      .slice(0, 60)
  }, [debouncedText, searchQuery.data, sourceFilter, officialQuery.data, sourcesQuery.data])

  const selected = rows.find(item => item.identifier === selectedId) ?? null
  const installedHubEntry = selected ? sourcesQuery.data?.installed?.[selected.identifier] : undefined

  const selectedInstalled =
    selected != null &&
    (installedNames.has(selected.name) ||
      installedNames.has(selected.identifier) ||
      Boolean(sourcesQuery.data?.installed[selected.identifier]))

  const previewQuery = useQuery({
    queryKey: ['skills-hub-native-preview', scopeKey, selected?.identifier],
    queryFn: () => previewSkillHub(selected!.identifier, profile),
    enabled: enabled && selected != null,
    staleTime: 5 * 60_000,
    retry: false
  })

  const scanQuery = useQuery({
    queryKey: ['skills-hub-native-scan', scopeKey, scanId, scanNonce],
    queryFn: () => scanSkillHub(scanId!, profile),
    enabled: enabled && selected != null && scanId === selected.identifier,
    staleTime: 0,
    retry: false
  })

  const scanAllowed =
    scanId === selected?.identifier &&
    scanQuery.isSuccess &&
    !scanQuery.isFetching &&
    scanQuery.data?.identifier === selected?.identifier &&
    scanQuery.data?.policy === 'allow'

  const installing = selected ? inFlight.has(selected.identifier) : false

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return
    }
    event.preventDefault()
    const startY = event.clientY
    const startHeight = height
    const column = sectionRef.current?.parentElement
    const columnMax = column ? column.clientHeight - HUB_LIST_RESERVED_PX : Number.POSITIVE_INFINITY
    const max = Math.max(HUB_MIN_PX, Math.round(Math.min(window.innerHeight * HUB_MAX_VH, columnMax)))
    setDragging(true)

    const onMove = (move: globalThis.PointerEvent) => {
      setPaneHeightOverride(
        HUB_PANE_ID,
        Math.round(Math.min(max, Math.max(HUB_MIN_PX, startHeight + (startY - move.clientY))))
      )
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      setDragging(false)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp, { once: true })
  }

  const installSelected = () => {
    if (!selected || selectedInstalled || installing || !scanAllowed) {
      return
    }
    const { identifier, name } = selected
    void installHubSkill(identifier, profile)
      .then(() => notify({ kind: 'success', title: 'Installed ' + name, message: '' }))
      .catch(err => {
        if (err instanceof HubActionCancelledError || err instanceof HubActionScopeChangedError) {
          return
        }
        notifyHubActionFailed(err, h.actionFailed, name, profile)
      })
  }

  const cancelSelected = () => {
    if (!selected) {
      return
    }
    void cancelQueuedHubSkill(selected.identifier, profile).catch(err =>
      notifyError(err, 'Could not cancel queued installation')
    )
  }

  const reviewMutation = async (kind: 'update' | 'uninstall') => {
    if (!selected || !installedHubEntry || !nativeLocal || mutationBusy) {
      return
    }
    setMutationPlan(null)
    setMutationError(null)
    setMutationBusy(true)

    try {
      const plan = await prepareSkillHubMutation(kind, installedHubEntry.name || selected.name, profile)

      if (
        plan.identifier !== selected.identifier ||
        plan.kind !== kind ||
        plan.local_edits !== false ||
        plan.requires_confirmation !== true
      ) {
        throw new Error('Selected skill does not match the verified change plan')
      }

      setMutationPlan(plan)
    } catch (err) {
      setMutationError(errorText(err))
    } finally {
      setMutationBusy(false)
    }
  }

  const confirmMutation = async () => {
    const plan = mutationPlan

    if (!plan || !nativeLocal || mutationBusy || plan.identifier !== selected?.identifier) {
      return
    }

    if (Date.now() / 1000 >= plan.expires_at) {
      setMutationPlan(null)
      setMutationError('This confirmation expired. Review the skill again.')

      return
    }

    setMutationPlan(null) // One-time confirmation, even when the RPC fails.
    setMutationError(null)
    setMutationBusy(true)

    try {
      await runConfirmedHubMutation(plan.identifier, plan.kind, plan.token, profile)
      notify({
        kind: 'success',
        title: plan.kind === 'uninstall' ? 'Skill archived' : 'Skill update check completed',
        message: 'A recovery copy is retained when files are replaced or archived.'
      })
      void sourcesQuery.refetch()
      void officialQuery.refetch()
    } catch (err) {
      if (!(err instanceof HubActionCancelledError || err instanceof HubActionScopeChangedError)) {
        setMutationError(errorText(err))
        notifyError(err, 'Skills Hub change failed')
      }
    } finally {
      setMutationBusy(false)
    }
  }

  const updateAll = () => {
    if (nativeLocal) {
      return
    } // No safe direct-stdio update job contract exists yet.
    void updateHubSkills(profile)
      .then(() => notify({ kind: 'success', title: 'Updated installed skills', message: '' }))
      .catch(err => notifyError(err, h.actionFailed))
  }

  return (
    <section
      aria-label={t.aroHub.hubAria}
      className={cn(
        'relative flex min-h-9 flex-col overflow-hidden border-t border-(--ui-stroke-secondary)',
        hidden && 'hidden'
      )}
      data-testid="aro-native-skills-hub"
      ref={sectionRef}
    >
      <div
        aria-hidden="true"
        className="group/hubsash absolute inset-x-0 top-0 z-10 h-1 -translate-y-1/2 cursor-row-resize"
        onDoubleClick={() => setPaneHeightOverride(HUB_PANE_ID, undefined)}
        onPointerDown={startDrag}
      >
        <div
          className={cn(
            'absolute inset-x-0 top-1/2 h-px -translate-y-1/2 transition-colors',
            dragging ? 'bg-(--ui-stroke-secondary)' : 'group-hover/hubsash:bg-(--ui-stroke-secondary)'
          )}
        />
      </div>
      <div className="flex shrink-0 items-center justify-between px-3 py-1.5">
        <span className="text-aro-2xs font-medium text-(--ui-text-tertiary)">{h.pickerTitle} · OLYQA</span>
        <div className="flex items-center gap-1">
          <Tip label={nativeLocal ? t.aroHub.bulkUnavailable : undefined}>
            <span className="inline-flex">
              <Button disabled={updating || nativeLocal} onClick={updateAll} size="xs" variant="text">
                {updating && <Loader2 className="size-3 animate-spin" />}
                {updating ? h.updating : h.updateAll}
              </Button>
            </span>
          </Tip>
          <Button onClick={() => setPaneHeightOverride(HUB_PANE_ID, open ? 0 : undefined)} size="xs" variant="text">
            {open ? h.pickerHide : h.pickerBrowse}
          </Button>
        </div>
      </div>
      {open && (
        <div className="flex min-h-0 flex-col gap-2 px-3 pb-2" style={{ flex: '0 1 ' + height + 'px' }}>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Input
              aria-label={t.aroHub.searchAria}
              className="min-w-32 flex-1"
              onChange={event => setSearchText(event.target.value)}
              placeholder={t.aroHub.searchPlaceholder}
              size="sm"
              type="search"
              value={searchText}
            />
            <Select
              onValueChange={value => {
                setSourceFilter(value)
                setSelectedId(null)
                setScanId(null)
              }}
              value={sourceFilter}
            >
              <SelectTrigger aria-label={t.aroHub.sourceAria} className="w-40" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.aroHub.allSources}</SelectItem>
                {(sourcesQuery.data?.sources ?? [])
                  .filter(item => item.searchable !== false)
                  .map(item => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Button
              aria-label={t.aroHub.refreshAria}
              onClick={() => {
                void sourcesQuery.refetch()
                void officialQuery.refetch()

                if (debouncedText) {
                  void searchQuery.refetch()
                }
              }}
              size="xs"
              variant="text"
            >
              {t.aroHub.refresh}
            </Button>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-panel border border-(--ui-stroke-secondary) md:grid-cols-[minmax(0,0.42fr)_minmax(0,0.58fr)]">
            <div
              aria-label={t.aroHub.resultsAria}
              className="min-h-0 overflow-y-auto border-b border-(--ui-stroke-secondary) md:border-b-0 md:border-r"
            >
              <div className="sticky top-0 border-b border-(--ui-stroke-tertiary) bg-(--ui-bg-quinary) px-2 py-1 text-aro-2xs text-(--ui-text-tertiary)">
                {debouncedText ? 'Search results' : 'Bundled & featured'}
                {searchQuery.data?.timed_out.length ? ' · some sources timed out' : ''}
              </div>
              {searchQuery.isFetching || (officialQuery.isLoading && !debouncedText) ? (
                <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                  <Loader2 className="size-3 animate-spin" /> Finding skills…
                </div>
              ) : searchQuery.isError || (!debouncedText && officialQuery.isError && sourcesQuery.isError) ? (
                <p className="px-3 py-3 text-xs text-destructive">
                  {errorText(searchQuery.error ?? sourcesQuery.error ?? officialQuery.error)}
                </p>
              ) : rows.length === 0 ? (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  {debouncedText
                    ? 'No matching skills found.'
                    : 'Search community registries or refresh the bundled catalog.'}
                </p>
              ) : (
                rows.map(item => (
                  <button
                    aria-pressed={selectedId === item.identifier}
                    className={cn(
                      'flex w-full flex-col gap-0.5 border-b border-(--ui-stroke-tertiary) px-3 py-2 text-left transition-colors hover:bg-(--ui-bg-quinary)',
                      selectedId === item.identifier && 'bg-(--ui-bg-quinary)'
                    )}
                    key={item.identifier}
                    onClick={() => {
                      setSelectedId(item.identifier)
                      setScanId(null)
                      setMutationPlan(null)
                      setMutationError(null)
                    }}
                    type="button"
                  >
                    <span className="flex w-full items-center justify-between gap-2 text-aro-xs font-medium">
                      <span className="truncate">{item.name}</span>
                      <span className="shrink-0 text-aro-2xs font-normal text-(--ui-text-tertiary)">
                        {installedNames.has(item.name) || Boolean(sourcesQuery.data?.installed[item.identifier])
                          ? 'Installed'
                          : item.source}
                      </span>
                    </span>
                    <span className="line-clamp-2 text-aro-2xs text-(--ui-text-tertiary)">{item.description}</span>
                  </button>
                ))
              )}
            </div>
            <div className="min-h-0 overflow-y-auto p-3 text-aro-xs">
              {selected ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{selected.name}</p>
                      <p className="break-all text-aro-2xs text-muted-foreground">
                        {selected.identifier} · {selected.trust_level}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        disabled={scanQuery.isFetching}
                        onClick={() => {
                          setScanId(selected.identifier)
                          setScanNonce(value => value + 1)
                        }}
                        size="xs"
                        variant="text"
                      >
                        {scanQuery.isFetching && <Loader2 className="size-3 animate-spin" />} Check security
                      </Button>
                      <Button
                        disabled={!scanAllowed || Boolean(selectedInstalled) || installing}
                        onClick={installSelected}
                        size="xs"
                        variant="textStrong"
                      >
                        {installing ? h.installing : selectedInstalled ? 'Installed' : h.install}
                      </Button>
                      {nativeLocal && installedHubEntry && !installing && (
                        <>
                          <Button
                            disabled={mutationBusy}
                            onClick={() => void reviewMutation('update')}
                            size="xs"
                            variant="text"
                          >
                            {t.aroHub.reviewUpdate}
                          </Button>
                          <Button
                            disabled={mutationBusy}
                            onClick={() => void reviewMutation('uninstall')}
                            size="xs"
                            variant="text"
                          >
                            {t.aroHub.reviewRemoval}
                          </Button>
                        </>
                      )}
                      {nativeLocal && installing && selectedAction?.actionName && (
                        <Tip label={t.aroHub.cancelTitle}>
                          <Button onClick={cancelSelected} size="xs" variant="text">
                            Cancel request
                          </Button>
                        </Tip>
                      )}
                    </div>
                  </div>
                  {mutationError && (
                    <p className="mt-2 text-destructive" role="alert">
                      {mutationError}
                    </p>
                  )}
                  {mutationPlan && mutationPlan.identifier === selected.identifier && (
                    <div className="mt-2 rounded-control border border-(--ui-stroke-secondary) p-2">
                      <p className="font-medium">
                        Confirm {mutationPlan.kind === 'uninstall' ? 'archiving' : 'updating'} {mutationPlan.name}?
                      </p>
                      <p className="mt-1 break-all text-muted-foreground">
                        Source: {mutationPlan.source} · {mutationPlan.identifier}
                      </p>
                      <p className="mt-1 break-all text-muted-foreground">
                        Verified files: {mutationPlan.current_hash}. A recovery copy will be kept if files change.
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        This action changes the selected profile only. It will check the files again before making
                        changes.
                      </p>
                      <div className="mt-2 flex gap-2">
                        <Button
                          disabled={mutationBusy}
                          onClick={() => void confirmMutation()}
                          size="xs"
                          variant="textStrong"
                        >
                          Confirm {mutationPlan.kind === 'uninstall' ? 'archive' : 'update'}
                        </Button>
                        <Button onClick={() => setMutationPlan(null)} size="xs" variant="text">
                          Keep unchanged
                        </Button>
                      </div>
                    </div>
                  )}
                  {scanId !== selected.identifier && (
                    <p className="mt-2 text-aro-2xs text-muted-foreground">
                      Run a security check before installing a skill.
                    </p>
                  )}
                  {scanQuery.isError && <p className="mt-2 text-destructive">{errorText(scanQuery.error)}</p>}
                  {scanId === selected.identifier && scanQuery.data && (
                    <div className="mt-2 rounded-control border border-(--ui-stroke-tertiary) p-2">
                      <p className="font-medium">
                        Security: {scanQuery.data.policy.toUpperCase()} · {scanQuery.data.verdict}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {scanQuery.data.policy_reason || scanQuery.data.summary || 'No additional details available.'}
                      </p>
                      {scanQuery.data.findings.length > 0 && (
                        <ul className="mt-1 space-y-1">
                          {scanQuery.data.findings.slice(0, 6).map((finding, i) => (
                            <li className="text-destructive" key={finding.file + '-' + finding.line + '-' + i}>
                              {finding.severity}: {finding.description}
                            </li>
                          ))}
                        </ul>
                      )}
                      {scanQuery.data.policy !== 'allow' && (
                        <p className="mt-1 text-muted-foreground">{t.aroHub.blocked}</p>
                      )}
                    </div>
                  )}
                  <div className="mt-3 border-t border-(--ui-stroke-tertiary) pt-2">
                    <p className="mb-1 font-medium">SKILL.md preview</p>
                    {previewQuery.isLoading ? (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="size-3 animate-spin" /> Loading preview…
                      </div>
                    ) : previewQuery.isError ? (
                      <p className="text-destructive">{errorText(previewQuery.error)}</p>
                    ) : (
                      <>
                        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-control bg-(--ui-bg-quinary) p-2 font-mono text-aro-mono text-(--ui-text-secondary)">
                          {previewQuery.data?.skill_md || selected.description || 'No SKILL.md content returned.'}
                        </pre>
                        {previewQuery.data?.files.length ? (
                          <p className="mt-1 text-aro-2xs text-muted-foreground">
                            {previewQuery.data.files.length} file(s) in bundle
                          </p>
                        ) : null}
                      </>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">{t.aroHub.selectPrompt}</p>
              )}
            </div>
          </div>
          <p className="shrink-0 px-1 text-aro-2xs leading-4 text-(--ui-text-quaternary)">
            Results come from bundled skills and configured public registries. Installing requires a successful scan.
          </p>
        </div>
      )}
    </section>
  )
})
