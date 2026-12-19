import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import type { ChangeEvent, ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { AroDeveloperSettings } from '@/aro/AroDeveloperSettings'
import { AroWorkspaceGitSettings } from '@/aro/AroWorkspaceGitSettings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getElevenLabsVoices, getHermesConfigSchema, saveHermesConfig } from '@/hermes'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'
import { isSubmitEnter } from '@/lib/ime'
import { $showFullBrowserUrl, setShowFullBrowserUrl } from '@/store/browser-full-url'
import { confirm } from '@/store/confirm'
import { $activeConnectionId } from '@/store/connections'
import {
  $dataUrlReadMaxMb,
  clampDataUrlReadMaxMb,
  DATA_URL_READ_DEFAULT_MAX_MB,
  DATA_URL_READ_MAX_MAX_MB,
  DATA_URL_READ_MIN_MAX_MB,
  refreshDataUrlReadMaxMb,
  setDataUrlReadMaxMb
} from '@/store/data-url-read-max'
import { recordSettingsSaved } from '@/store/desktop-metrics'
import { $disableF12, setDisableF12 } from '@/store/disable-f12'
import { $alwaysExternalLinks, setAlwaysExternalLinks } from '@/store/external-links'
import { $keepAwake, setKeepAwake } from '@/store/keep-awake'
import { notify, notifyError } from '@/store/notifications'
import { $activeGatewayProfile } from '@/store/profile'
import { repoDiscoveryPolicyFromConfig, repoDiscoveryPolicySignature, scanAndRecordRepos } from '@/store/projects'
import { $settingsRequestProfile } from '@/store/settings-scope'
import type { HermesConfigRecord } from '@/types/hermes'

import { hermesConfigCacheWriter, useHermesConfigRecord } from '../hooks/use-config-record'
import { useOnProfileSwitch } from '../hooks/use-on-profile-switch'
import { PanelEmpty } from '../overlays/panel'

import { ConfigField } from './config-field'
import { MAX_ARO_CONFIG_IMPORT_BYTES, parseAroConfigImport } from './config-import-validation'
import { configSubpageForField } from './config-subpages'
import { expectedConfigFields, mergeSavedConfigPatch } from './config-write-guards'
import { aroConfigSettingDescriptors, visibleAroConfigSettings } from './dynamic-config-settings'
import {
  clearsEnabledToolsets,
  diffConfig,
  enumOptionsFor,
  getNested,
  isExternalMemoryProvider,
  setNested
} from './helpers'
import { MemoryConnect } from './memory/connect'
import { ProviderConfigPanel } from './memory/provider-config-panel'
import { ModelSettings, ModelSettingsSkeleton } from './model-settings'
import { PoolLimitsSetting } from './pool-limits-setting'
import { EmptyState, ListRow, SettingsContent, SettingsGroup, SettingsSkeleton, ToggleRow } from './primitives'
import { SettingsProfileScope } from './profile-scope'
import { QuickEntrySettings } from './quick-entry-settings'
import { AroSavedSafetyOverview } from './saved-safety-overview'
import { SETTING_IDS, settingElementId } from './settings-manifest'
import { settingsDraftIdentity, settingsSchemaQueryKey } from './settings-query-identity'
import { SharedMetricsSettings } from './shared-metrics-settings'
import { useSettingDeepLink } from './use-setting-deep-link'

export function ConfigSettings({
  activeSectionId,
  subpage,
  onConfigSaved,
  onMainModelChanged,
  importInputRef
}: ConfigSettingsProps) {
  // Shared "Applies to" scope (null → the app's active profile). Remount the
  // inner page per scope so every draft/seed/autosave ref resets wholesale
  // when the target profile changes — the same guarantee useOnProfileSwitch
  // provides for app-wide switches, without hand-clearing each piece.
  const scopeProfile = useStore($settingsRequestProfile)
  const connectionId = useStore($activeConnectionId)
  const activeGatewayProfile = useStore($activeGatewayProfile)

  return (
    <ConfigSettingsInner
      activeGatewayProfile={activeGatewayProfile}
      activeSectionId={activeSectionId}
      connectionId={connectionId}
      importInputRef={importInputRef}
      key={settingsDraftIdentity(connectionId, scopeProfile, activeGatewayProfile)}
      onConfigSaved={onConfigSaved}
      onMainModelChanged={onMainModelChanged}
      scopeProfile={scopeProfile}
      subpage={subpage}
    />
  )
}

interface ConfigSettingsProps {
  activeSectionId: string
  /** Undefined preserves the full section for existing embedded consumers. */
  subpage?: string
  onConfigSaved?: () => void
  onMainModelChanged?: (provider: string, model: string) => void
  importInputRef: React.RefObject<HTMLInputElement | null>
}

function ConfigSettingsInner({
  activeSectionId,
  subpage,
  onConfigSaved,
  onMainModelChanged,
  importInputRef,
  scopeProfile,
  connectionId,
  activeGatewayProfile
}: ConfigSettingsProps & { scopeProfile: string | undefined; connectionId: string | null; activeGatewayProfile: string }) {
  const { t } = useI18n()
  const c = t.settings.config
  const keepAwake = useStore($keepAwake)
  const disableF12 = useStore($disableF12)
  const alwaysExternalLinks = useStore($alwaysExternalLinks)
  // The editable draft is local (debounced autosave watches it), but it's seeded
  // from — and saved back through — the shared config cache, so edits are visible
  // in the MCP/model surfaces and reopening the page doesn't reload-flash.
  const [config, setConfig] = useState<HermesConfigRecord | null>(null)

  const {
    data: loadedConfig,
    isError: configLoadFailed,
    refetch: refetchConfig,
    writeScope
  } = useHermesConfigRecord(scopeProfile)

  // Writes land on the same cache key the query above reads (base key when
  // following the active profile, suffixed when a scope override is set).
  // Pin the cache slot to the gateway this editor opened, not the gateway
  // active when an in-flight save eventually resolves.
  const writeConfigCache = useMemo(
    () => hermesConfigCacheWriter(scopeProfile, connectionId),
    [scopeProfile, connectionId]
  )

  const {
    data: schemaResponse,
    isError: schemaFailed,
    refetch: refetchSchema
  } = useQuery({
    // Base key when following the active profile (matches every pre-existing
    // consumer); suffixed only for an explicit scope override.
    // The selected backend can have a different dynamic provider catalog
    // and capability flags; never reuse A's schema for gateway B.
    queryKey: settingsSchemaQueryKey(connectionId, scopeProfile, activeGatewayProfile),
    queryFn: () => getHermesConfigSchema(scopeProfile),
    staleTime: 5 * 60 * 1000
  })

  const schema = schemaResponse?.fields ?? null
  const [elevenLabsVoiceOptions, setElevenLabsVoiceOptions] = useState<string[] | null>(null)
  const [elevenLabsVoiceLabels, setElevenLabsVoiceLabels] = useState<Record<string, string>>({})
  const saveVersionRef = useRef(0)
  const savedDiscoverySignatureRef = useRef<string | undefined>(undefined)
  const [saveVersion, setSaveVersion] = useState(0)
  const [saveIssue, setSaveIssue] = useState(false)

  // Seed the local draft once, the first time the shared record lands.
  // Background refetches thereafter must not clobber in-progress edits.
  const configSeeded = useRef(false)
  // Snapshot of the record as it was when the draft was seeded. Autosave
  // diffs the draft against this (not against disk) so a field the user
  // never touched — possibly changed out-of-band by `hermes config set`
  // while this page sat open — is never resent with its stale value.
  const configBaselineRef = useRef<HermesConfigRecord | null>(null)
  // Serializes autosave requests so an older save that's still in flight can't
  // resolve after a newer one and re-advance the baseline / cache with stale
  // data — each save's diff+request only starts once the previous one lands.
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())

  // eslint-disable-next-line no-restricted-syntax -- legitimate non-atom ref write (see eslint rule comment)
  useEffect(() => {
    if (loadedConfig && !configSeeded.current) {
      configSeeded.current = true
      configBaselineRef.current = loadedConfig
      savedDiscoverySignatureRef.current = repoDiscoveryPolicySignature(repoDiscoveryPolicyFromConfig(loadedConfig))
      setConfig(loadedConfig)
    }
  }, [loadedConfig])

  // A profile switch invalidates (but doesn't clear) the shared config query, so
  // the local draft would otherwise keep profile A's data and autosave it into
  // B. Drop the seed + draft (re-seeds from B's refetch) and zero saveVersion so
  // the pending debounced autosave is cancelled by its effect cleanup.
  useOnProfileSwitch(() => {
    configSeeded.current = false
    configBaselineRef.current = null
    savedDiscoverySignatureRef.current = undefined
    setConfig(null)
    saveVersionRef.current = 0
    setSaveVersion(0)
    setSaveIssue(false)
    saveQueueRef.current = Promise.resolve()
  })

  useEffect(() => {
    let cancelled = false

    getElevenLabsVoices(scopeProfile)
      .then(result => {
        if (cancelled || !result.available) {
          return
        }

        setElevenLabsVoiceOptions(result.voices.map(voice => voice.voice_id))
        setElevenLabsVoiceLabels(Object.fromEntries(result.voices.map(voice => [voice.voice_id, voice.label])))
      })
      .catch(() => {
        if (!cancelled) {
          setElevenLabsVoiceOptions(null)
          setElevenLabsVoiceLabels({})
        }
      })

    return () => void (cancelled = true)
    // scopeProfile is constant per mount (the inner component is keyed on it).
  }, [scopeProfile])

  // eslint-disable-next-line no-restricted-syntax -- autosave bookkeeping refs, not an atom mirror
  useEffect(() => {
    if (!config || saveVersion === 0) {
      return
    }

    const v = saveVersion
    const snapshot = config

    const t = window.setTimeout(() => {
      // Chained onto the queue (not fired directly) so an older save that's
      // still awaiting its response can't land after this one and undo its
      // baseline advance — each save's diff is computed once its predecessor
      // has fully resolved.
      saveQueueRef.current = saveQueueRef.current.then(async () => {
        try {
          const patch = diffConfig(configBaselineRef.current ?? {}, snapshot)

          if (Object.keys(patch).length === 0) {
            return
          }

          // Conditional saves are advertised by this exact backend's schema.
          // Legacy remote integrations retain their original two-arg writes;
          // OLYQA runtimes reject stale changes to any edited field with HTTP 409.
          const result = schemaResponse?.capabilities?.conditional_config_updates
            ? await saveHermesConfig(patch, writeScope ?? scopeProfile, {
                expectedFields: expectedConfigFields(configBaselineRef.current ?? {}, patch)
              })
            : await saveHermesConfig(patch, writeScope ?? scopeProfile)

          if (!result.ok) {
            throw new Error(c.autosaveFailed)
          }

          // The saved snapshot becomes the new baseline, so the next autosave
          // diffs against what's actually on disk instead of the page-load
          // (or last-baseline) copy — otherwise reverting a field to its
          // pre-save value diffs to nothing and the revert never reaches disk.
          configBaselineRef.current = snapshot

          // Mirror the saved record into the shared cache so MCP/model surfaces
          // reflect the edit without their own refetch.
          // The HTTP request retains the profile and gateway origin of the
          // original GET. A late response must not paint a different active
          // profile's cache (even when the gateway id is unchanged).
          const scopeStillActive = $activeConnectionId.get() === connectionId &&
            (scopeProfile != null || $activeGatewayProfile.get() === activeGatewayProfile)

          if (scopeStillActive) {
            writeConfigCache(previous =>
              previous ? mergeSavedConfigPatch(previous, patch) : snapshot
            )
            setSaveIssue(false)
          }
          const savedScope = writeScope ?? scopeProfile

          recordSettingsSaved(patch, schema ?? {}, typeof savedScope === 'string' ? savedScope : savedScope?.profile)

          if (saveVersionRef.current === v && scopeStillActive) {
            // The repo-discovery scan reads the ACTIVE profile's workspace
            // policy; skip it when this page is editing another profile.
            if (scopeProfile == null) {
              const discoverySignature = repoDiscoveryPolicySignature(repoDiscoveryPolicyFromConfig(snapshot))

              if (savedDiscoverySignatureRef.current !== discoverySignature) {
                savedDiscoverySignatureRef.current = discoverySignature
                await scanAndRecordRepos(true)
              }
            }

            onConfigSaved?.()
          }
        } catch (err) {
          if (saveVersionRef.current === v) {
            setSaveIssue(true)
            notifyError(err, c.autosaveFailed)
          }
        }
      })
    }, 550)

    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- copy is stable; avoid re-scheduling autosave on locale change
  }, [config, onConfigSaved, saveVersion, writeScope, scopeProfile])

  const applyConfig = (next: HermesConfigRecord) => {
    saveVersionRef.current += 1
    setConfig(next)
    setSaveVersion(saveVersionRef.current)
  }

  const reloadAfterSaveFailure = async () => {
    const approved = await confirm({
      destructive: true,
      title: 'Reload OLYQA settings from the backend? Unsaved changes on this page will be discarded.'
    })

    if (!approved) {
      return
    }

    // Ensure a previous in-flight write cannot advance the baseline after a
    // user explicitly refreshes. Never retry a conflicted snapshot blindly.
    await saveQueueRef.current

    try {
      // A failed refetch can still expose the old cached record. Only discard
      // the unsaved draft after the backend has returned a fresh record.
      const refreshed = await refetchConfig({ throwOnError: true })

      if (!refreshed.data) {
        throw new Error('The backend did not return a configuration.')
      }

      configSeeded.current = true
      configBaselineRef.current = refreshed.data
      savedDiscoverySignatureRef.current = repoDiscoveryPolicySignature(
        repoDiscoveryPolicyFromConfig(refreshed.data)
      )
      saveVersionRef.current = 0
      setSaveVersion(0)
      setConfig(refreshed.data)
      setSaveIssue(false)
    } catch (error) {
      notifyError(error, c.failedLoad)
    }
  }

  const updateConfig = (next: HermesConfigRecord) => {
    // Guard the single most destructive config edit: clearing the entire
    // "Enabled Toolsets" list silently disables memory, terminal, web search,
    // delegation, and most tools, and a stray select-all + Backspace can do it.
    // Auto-save is debounced with no undo, so confirm a non-empty → empty
    // transition before applying it. Every other edit passes through untouched.
    if (config && clearsEnabledToolsets(config, next)) {
      void confirm({ destructive: true, title: c.toolsetsWipeConfirm }).then(ok => {
        if (ok) {
          applyConfig(next)
        }
      })

      return
    }

    applyConfig(next)
  }

  const showModelSettings =
    activeSectionId === 'model' && (subpage === undefined || ['main', 'auxiliary', 'moa'].includes(subpage))

  const showDesktopSettings = activeSectionId === 'advanced' && (subpage === undefined || subpage === 'desktop')
  const showWorkspaceGit = activeSectionId === 'workspace' && (subpage === undefined || subpage === 'projects')
  const showAttachments = activeSectionId === 'chat' && (subpage === undefined || subpage === 'attachments')
  const showSharedMetrics = activeSectionId === 'safety' && subpage === 'privacy'
  const showSavedSafety = activeSectionId === 'safety' && (subpage === undefined || subpage === 'approvals')

  // Deep-link target from the command palette (?field=<key>): scroll the row
  // into view and flash it, then drop the param so it doesn't re-fire.
  const [searchParams, setSearchParams] = useSearchParams()
  const targetField = searchParams.get('field')
  const [disclosedVoiceField, setDisclosedVoiceField] = useState<string | null>(null)

  useEffect(() => {
    setDisclosedVoiceField(null)
  }, [activeSectionId, subpage])

  useSettingDeepLink(`config:${activeSectionId}`, page => subpage === undefined || page === subpage)

  useEffect(() => {
    if (!targetField || !config || !schema) {
      return
    }

    const element = document.getElementById(`setting-field-${targetField}`)

    if (!element) {
      return
    }

    // Search is an explicit request to edit this row, not to activate its
    // provider. Retain it after consuming the one-shot link until page exit.
    if (activeSectionId === 'voice') {
      setDisclosedVoiceField(targetField)
    }

    element.scrollIntoView({ behavior: 'smooth', block: 'center' })

    if (!element.hasAttribute('tabindex')) {
      element.tabIndex = -1
    }

    element.focus({ preventScroll: true })
    element.classList.add('setting-field-highlight')

    const timeout = window.setTimeout(() => element.classList.remove('setting-field-highlight'), 1600)

    setSearchParams(
      previous => {
        const next = new URLSearchParams(previous)
        next.delete('field')

        return next
      },
      { replace: true }
    )

    return () => window.clearTimeout(timeout)
  }, [activeSectionId, config, schema, setSearchParams, subpage, targetField])

  function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]

    if (!file) {
      return
    }

    if (file.size > MAX_ARO_CONFIG_IMPORT_BYTES) {
      notifyError(new Error('OLYQA configuration exceeds the 4 MiB import limit.'), c.invalidJson)
      e.target.value = ''
      return
    }

    const reader = new FileReader()

    reader.onload = () => {
      try {
        // A user-selected backup is untrusted input. Never let an array,
        // primitive, prototype-polluting key or excessive nesting reach the
        // scoped config autosave / backend deep-merge code.
        updateConfig(parseAroConfigImport(String(reader.result)))
        notify({ kind: 'success', title: c.imported, message: t.common.saving })
      } catch (err) {
        notifyError(err, c.invalidJson)
      }
    }

    reader.readAsText(file)
    e.target.value = ''
  }

  // Keep the model controller and pending MoA saves at a stable position when
  // selecting siblings or returning to the first page through the parent.
  const renderPage = (children: ReactNode) => (
    <SettingsContent>
      <SettingsProfileScope className="mb-5" />
      {activeSectionId === 'model' && (
        <div className={showModelSettings ? 'mb-6' : undefined}>
          <ModelSettings onMainModelChanged={onMainModelChanged} scopeProfile={scopeProfile} subpage={subpage} />
        </div>
      )}
      {children}
      <input
        accept=".json,application/json"
        className="hidden"
        onChange={handleImport}
        ref={importInputRef}
        type="file"
      />
    </SettingsContent>
  )

  if (!config || !schema) {
    // A failed config/schema fetch must surface a retry, not spin forever.
    if ((configLoadFailed && !config) || (schemaFailed && !schema)) {
      const errorPanel = (
        <div className="flex min-h-48 flex-1">
          <PanelEmpty
            action={
              <Button
                onClick={() => {
                  void refetchConfig()
                  void refetchSchema()
                }}
                size="sm"
              >
                {t.skills.refresh}
              </Button>
            }
            icon="error"
            title={c.failedLoad}
          />
        </div>
      )

      // Git preference and OLYQA developer flags are device-local settings,
      // independent of the remote config/schema RPC. Keep them editable on
      // connection failure, alongside the honest retry state, rather than
      // hiding everything behind a broken backend request.
      return showWorkspaceGit || showDesktopSettings ? (
        <SettingsContent>
          <p className="mb-3 text-xs text-muted-foreground">
            Device-local preferences remain available while OLYQA configuration is disconnected.
          </p>
          {showWorkspaceGit ? <AroWorkspaceGitSettings /> : null}
          {showDesktopSettings ? <AroDeveloperSettings /> : null}
          {errorPanel}
        </SettingsContent>
      ) : (
        errorPanel
      )
    }

    // Every section keeps its shape via a skeleton; model gets its bespoke one
    // (its catalog fetch is the slow part), the rest the shared field rhythm.
    if (showModelSettings) {
      return (
        <SettingsContent>
          <SettingsProfileScope className="mb-5" />
          <div className="mb-6">
            <ModelSettingsSkeleton subpage={subpage} />
          </div>
        </SettingsContent>
      )
    }

    return <SettingsSkeleton sections={[{ rows: 6 }]} />
  }

  // S1: one OLYQA-owned descriptor pipeline reuses the backend schema, the
  // existing curated fields and active provider capabilities. Search deep-links
  // can reveal a saved inactive voice field without changing the provider.
  // Descriptors never include config values or credential previews.
  const visibleFields = visibleAroConfigSettings(
    aroConfigSettingDescriptors({
      section: activeSectionId,
      subpage,
      schema,
      config,
      disclosedFields: [targetField ?? '', disclosedVoiceField ?? '']
    })
  )

  const showEmptyState =
    visibleFields.length === 0 &&
    (subpage === undefined
      ? activeSectionId !== 'chat'
      : !showModelSettings && !showDesktopSettings && !showWorkspaceGit && !showAttachments && !showSharedMetrics && !showSavedSafety)

  return renderPage(
    <>
      {saveIssue ? (
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-(--ui-border-soft) bg-card/50 p-3"
          role="alert"
        >
          <p className="max-w-lg text-xs text-foreground">
            Your latest Settings edit was not saved. The backend may have changed elsewhere or be disconnected.
            Reload the latest configuration to resolve the difference; this discards uncommitted changes.
          </p>
          <Button onClick={() => void reloadAfterSaveFailure()} size="sm">
            Reload latest
          </Button>
        </div>
      ) : null}
      {/* Device-local desktop prefs (not config.yaml) — they live here since
          keeping the machine awake and the global Quick Entry chord are both
          power-user, this-computer-only knobs. */}
      {showDesktopSettings && (
        <>
          <ToggleRow
            checked={keepAwake}
            description={c.keepAwakeDesc}
            id={settingElementId(SETTING_IDS.advanced.keepAwake)}
            label={c.keepAwakeTitle}
            onChange={setKeepAwake}
          />
          <ToggleRow
            checked={disableF12}
            description={c.disableF12Desc}
            id={settingElementId(SETTING_IDS.advanced.disableF12)}
            label={c.disableF12Title}
            onChange={setDisableF12}
          />
          <ToggleRow
            checked={alwaysExternalLinks}
            description={c.alwaysExternalLinksDesc}
            label={c.alwaysExternalLinksTitle}
            onChange={setAlwaysExternalLinks}
          />
          <PoolLimitsSetting />
          <QuickEntrySettings />
        </>
      )}
      {/* A read-only summary of saved preferences, not enforced policy. */}
      {showSavedSafety ? <AroSavedSafetyOverview config={config} /> : null}
      {/* OLYQA-only developer and workspace preferences are not duplicated in
          Appearance and do not mutate the backend config schema. */}
      {showDesktopSettings ? <AroDeveloperSettings /> : null}
      {showWorkspaceGit ? <AroWorkspaceGitSettings /> : null}
      {/* Device-local attach/preview byte cap (main-process IPC guard). Chat is
          where image-attachment behavior already lives, so this sits above the
          schema fields for that section. */}
      {showAttachments ? <AttachmentSizeSetting /> : null}
      {/* Shared metrics are two coupled opt-ins with a consent side effect, so they
          go through their own RPC rather than the generic field autosave. */}
      {showSharedMetrics ? <SharedMetricsSettings /> : null}
      {activeSectionId === 'browser' && !subpage && (
        <SettingsGroup>
          <ToggleRow
            checked={alwaysExternalLinks}
            description={c.alwaysExternalLinksDesc}
            label={c.alwaysExternalLinksTitle}
            onChange={setAlwaysExternalLinks}
          />
          <BrowserAddressSetting />
        </SettingsGroup>
      )}
      {activeSectionId === 'voice' ? (
        <ListRow description={c.voiceShortcutHintDesc} title={c.voiceShortcutHintTitle} />
      ) : null}
      {showEmptyState ? (
        <EmptyState description={c.emptyDesc} title={c.emptyTitle} />
      ) : visibleFields.length === 0 ? null : (
        <div className="grid gap-1">
          {renderConfigFieldGroups(
            activeSectionId,
            subpage,
            t.settings.subpages,
            visibleFields.map(({ key, schema: field }) => (
                <div className="scroll-mt-6 rounded-panel" id={`setting-field-${key}`} key={key}>
                  <ConfigField
                    descriptionExtra={
                      key === 'memory.provider' && isExternalMemoryProvider(getNested(config, key)) ? (
                        <MemoryConnect profile={scopeProfile} provider={String(getNested(config, key))} />
                      ) : undefined
                    }
                    enumOptions={
                      key === 'tts.elevenlabs.voice_id'
                        ? enumOptionsFor(key, getNested(config, key), config, elevenLabsVoiceOptions ?? undefined)
                        : enumOptionsFor(key, getNested(config, key), config)
                    }
                    onChange={value => updateConfig(setNested(config, key, value))}
                    optionLabels={key === 'tts.elevenlabs.voice_id' ? elevenLabsVoiceLabels : undefined}
                    schema={field}
                    schemaKey={key}
                    value={getNested(config, key)}
                  />
                  {key === 'memory.provider' && isExternalMemoryProvider(getNested(config, key)) ? (
                    <ProviderConfigPanel
                      key={String(getNested(config, key))}
                      profile={scopeProfile}
                      provider={String(getNested(config, key))}
                    />
                  ) : null}
                </div>
            ))
          )}
        </div>
      )}
    </>
  )
}

function BrowserAddressSetting() {
  const { t } = useI18n()
  const show = useStore($showFullBrowserUrl)

  return (
    <ToggleRow
      checked={show}
      description={t.preview.web.showFullUrlDescription}
      label={t.preview.web.showFullUrl}
      onChange={setShowFullBrowserUrl}
    />
  )
}

function renderConfigFieldGroups(
  section: string,
  subpage: string | undefined,
  labels: Record<string, string>,
  rows: React.ReactElement[]
) {
  if (section !== 'browser') {
    return rows
  }

  if (subpage) {
    return <SettingsGroup>{rows}</SettingsGroup>
  }

  const profile = rows.filter(row => configSubpageForField(section, String(row.key)) === 'profile')
  const network = rows.filter(row => configSubpageForField(section, String(row.key)) !== 'profile')

  return (
    <>
      {profile.length > 0 && <SettingsGroup>{profile}</SettingsGroup>}
      {network.length > 0 && (
        <section className="mt-3">
          <h3 className="mb-3 text-sm font-semibold text-foreground">{labels.browserNetwork}</h3>
          <SettingsGroup>{network}</SettingsGroup>
        </section>
      )}
    </>
  )
}

/** Free-form MB cap for Desktop's data-URL attach/preview path (main-process). */
function AttachmentSizeSetting() {
  const { t } = useI18n()
  const c = t.settings.config
  const stored = useStore($dataUrlReadMaxMb)
  const [draft, setDraft] = useState(String(stored))

  useEffect(() => {
    void refreshDataUrlReadMaxMb()
  }, [])

  useEffect(() => {
    setDraft(String(stored))
  }, [stored])

  const commit = () => {
    // An empty draft means "reset to the default", not the 1 MB floor
    // (Number('') === 0 would otherwise clamp down to the floor).
    const applied = draft.trim() === '' ? DATA_URL_READ_DEFAULT_MAX_MB : clampDataUrlReadMaxMb(draft)

    // Unchanged: snap the draft back to the stored value and skip the
    // pointless IPC write + haptic.
    if (applied === stored) {
      setDraft(String(stored))

      return
    }

    void setDataUrlReadMaxMb(applied).then(next => {
      setDraft(String(next))

      // On a bridge write failure the store keeps the old value; only
      // celebrate when the new cap actually landed.
      if (next === applied) {
        triggerHaptic('selection')
      }
    })
  }

  return (
    <ListRow
      action={
        <div className="flex items-center gap-2">
          <Input
            aria-label={c.attachmentSizeLabel}
            className="w-20"
            inputMode="numeric"
            max={DATA_URL_READ_MAX_MAX_MB}
            min={DATA_URL_READ_MIN_MAX_MB}
            onBlur={commit}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (isSubmitEnter(event)) {
                event.currentTarget.blur()
              }
            }}
            type="number"
            value={draft}
          />
          <span className="text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
            {c.attachmentSizeUnit}
          </span>
        </div>
      }
      description={c.attachmentSizeDesc}
      id={settingElementId(SETTING_IDS.chat.attachmentSize)}
      title={c.attachmentSizeTitle}
    />
  )
}
