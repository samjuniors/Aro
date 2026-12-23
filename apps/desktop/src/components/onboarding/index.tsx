import type { ModelOptionProvider } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'

import { useWindowsProviderVault, WindowsVaultKeyControl } from '@/app/settings/windows-provider-vault'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getGlobalModelOptions } from '@/hermes'
import { useI18n } from '@/i18n'
import { Check, ChevronLeft, ChevronRight, KeyRound, Loader2 } from '@/lib/icons'
import { isSubmitEnter } from '@/lib/ime'
import { isProviderSetupErrorMessage } from '@/lib/provider-setup-errors'
import { cn } from '@/lib/utils'
import { $desktopBoot, type DesktopBootState } from '@/store/boot'
import { $firstRunSetupVisible } from '@/store/first-run'
import { $freeTierStatus, FREE_TIER_MODEL, freeTierSetupFailure } from '@/store/free-tier'
import { openFreeTierSignIn } from '@/store/free-tier-sign-in'
import { $setupReadyTick } from '@/store/live-sync'
import { $localModelsEnabled } from '@/store/local-models-flag'
import {
  $desktopOnboarding,
  ackFreeTierIntro,
  clearFreeTierIntro,
  clearPendingProviderOAuth,
  closeManualOnboarding,
  confirmOnboardingModel,
  DEFAULT_MANUAL_ONBOARDING_REASON,
  DEFAULT_ONBOARDING_REASON,
  dismissFirstRunOnboarding,
  type OnboardingContext,
  peekPendingProviderOAuth,
  refreshOnboarding,
  saveOnboardingApiKey,
  setOnboardingMode,
  startManualOnboarding,
  startProviderOAuth
} from '@/store/onboarding'
import { $onboardingSurfaces, onboardingSurfaceActive } from '@/store/onboarding-presence'
import { openFolderAsProject } from '@/store/projects'

import { DocsLink, FlowPanel, Status } from './flow'
import { OnboardingLocalSetup } from './local-setup'
import { ProjectStep } from './project-step'
import { LocalModelsProviderRow, ProviderRow, sortProviders } from './providers'
import { SetupFrame } from './setup-frame'

export {
  FeaturedProviderRow,
  FireworksProviderRow,
  KeyProviderRow,
  LocalModelsProviderRow,
  OpenRouterProviderRow,
  ProviderRow,
  providerTitle,
  sortProviders
} from './providers'

import { $gateway, activeGatewayConnectionId } from '@/store/gateway'
import { captureOnboardingScope, requestOnboardingGateway } from '@/store/onboarding-scope'

interface DesktopOnboardingOverlayProps {
  enabled: boolean
  onCompleted?: () => void
  profile: string
  requestGateway: OnboardingContext['requestGateway']
}

export interface ApiKeyOption {
  description?: string
  docsUrl: string
  envKey: string
  id: string
  name: string
  placeholder?: string
  short?: string
}

// Curated order: the three frontier labs first (Claude, OpenAI, Grok), then
// other strong coding models, an aggregator, and local. Everything else the
// backend knows follows alphabetically.
const API_KEY_OPTIONS: ApiKeyOption[] = [
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    envKey: 'ANTHROPIC_API_KEY',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    placeholder: 'sk-ant-...'
  },
  {
    id: 'openai',
    name: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    docsUrl: 'https://platform.openai.com/api-keys'
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    envKey: 'XAI_API_KEY',
    docsUrl: 'https://console.x.ai/'
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    docsUrl: 'https://aistudio.google.com/app/apikey'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    envKey: 'DEEPSEEK_API_KEY',
    docsUrl: 'https://platform.deepseek.com/api_keys'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    envKey: 'OPENROUTER_API_KEY',
    docsUrl: 'https://openrouter.ai/keys'
  },
  {
    id: 'local',
    name: 'Local / custom endpoint',
    description: 'Ollama, LM Studio, vLLM or any OpenAI-compatible server.',
    envKey: 'OPENAI_BASE_URL',
    docsUrl: 'https://github.com/ollama/ollama/blob/main/docs/openai.md',
    placeholder: 'http://127.0.0.1:11434/v1'
  }
]

// Build the FULL API-key provider catalog from the backend model options so the
// onboarding / Providers key form lists every `api_key` provider `hermes model`
// knows about — not just the hand-curated five. Curated entries keep their
// richer copy + placeholders and float to the top (recommended defaults); every
// other api_key provider is appended with a generic "paste {KEY}" affordance.
// OAuth / external providers are intentionally excluded here — they go through
// the OAuth picker / sign-in flow, not a pasted key.
function useApiKeyCatalog(scope: OnboardingContext['scope']): ApiKeyOption[] {
  const [rows, setRows] = useState<ModelOptionProvider[]>([])

  useEffect(() => {
    let cancelled = false

    // Best-effort — on failure the curated defaults still render. Wrapped in
    // Promise.resolve().then so a synchronous throw (e.g. no desktop bridge in
    // tests) is funneled into the same .catch instead of escaping.
    void Promise.resolve()
      .then(() => getGlobalModelOptions({ includeUnconfigured: true, explicitOnly: false }, scope))
      .then(res => {
        if (!cancelled) {
          setRows(res.providers ?? [])
        }
      })
      .catch(() => {
        // Ignore — fall back to the curated API_KEY_OPTIONS only.
      })

    return () => {
      cancelled = true
    }
  }, [scope])

  return useMemo(() => {
    const curatedByEnv = new Map(API_KEY_OPTIONS.map(o => [o.envKey, o]))
    const derived: ApiKeyOption[] = []
    const seenEnv = new Set<string>(API_KEY_OPTIONS.map(o => o.envKey))

    for (const row of rows) {
      // Only api_key providers can be activated with a pasted key. Skip OAuth /
      // external / managed flows and anything missing an env var to write to.
      if (row.auth_type && row.auth_type !== 'api_key') {
        continue
      }

      const envKey = row.key_env

      if (!envKey || seenEnv.has(envKey)) {
        continue
      }

      seenEnv.add(envKey)
      derived.push({
        id: row.slug,
        name: row.name,
        envKey,
        description: `Direct API access to ${row.name}.`,
        docsUrl: ''
      })
    }

    // Curated first (recommended order), then the rest alphabetically so the
    // long tail is scannable.
    derived.sort((a, b) => a.name.localeCompare(b.name))

    return [...API_KEY_OPTIONS.filter(o => curatedByEnv.has(o.envKey)), ...derived]
  }, [rows])
}

const ONBOARDING_EXIT_MS = 180

export function DesktopOnboardingOverlay({
  enabled,
  onCompleted,
  profile,
  requestGateway
}: DesktopOnboardingOverlayProps) {
  const { t } = useI18n()
  const onboarding = useStore($desktopOnboarding)
  const boot = useStore($desktopBoot)
  useStore($onboardingSurfaces)
  const onCompletedRef = useRef(onCompleted)
  onCompletedRef.current = onCompleted
  useStore($gateway)
  const connectionId = activeGatewayConnectionId()

  const scope = useMemo(
    () => onboarding.targetScope ?? captureOnboardingScope({ connectionId, profile }),
    [onboarding.targetScope, profile, connectionId]
  )

  // Async flows retain the initiating route even after the overlay closes.
  const ctx = useMemo<OnboardingContext>(
    () => ({
      scope,
      profile: scope.profile ?? undefined,
      requestGateway:
        scope.connectionId || (scope.profile && onboarding.targetScope)
          ? (method, params) => requestOnboardingGateway(scope, method, params)
          : requestGateway,
      onCompleted: () => onCompletedRef.current?.()
    }),
    [onboarding.targetScope, scope, requestGateway]
  )

  const [projectStep, setProjectStep] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const lifecycle = useRef(0)
  const exitPending = useRef(false)
  const exitTimer = useRef<number | null>(null)

  // Lifecycle invalidation owns pending exits; this is not a mirrored store value.
  // eslint-disable-next-line no-restricted-syntax
  useEffect(() => {
    setLeaving(false)

    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Generation counter, not a DOM ref.
      lifecycle.current++
      exitPending.current = false

      if (exitTimer.current !== null) {
        window.clearTimeout(exitTimer.current)
      }
    }
  }, [scope])

  const exit = (complete: () => void) => {
    const reduce =
      document.documentElement.dataset.motion === 'reduced' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (reduce) {
      exitPending.current = false
      complete()

      return
    }

    setLeaving(true)
    exitTimer.current = window.setTimeout(() => {
      exitTimer.current = null
      exitPending.current = false
      setLeaving(false)
      complete()
    }, ONBOARDING_EXIT_MS)
  }

  const finalizeOnboarding = (dir?: string) => {
    if (exitPending.current) {
      return
    }

    exitPending.current = true
    exit(() => {
      confirmOnboardingModel(ctx)

      if (dir) {
        void openFolderAsProject(dir)
      }
    })
  }

  const dismissFreeTierIntro = async (after?: () => void) => {
    if (exitPending.current) {
      return
    }

    exitPending.current = true

    const owner = lifecycle.current

    // The backend acknowledgment is the authority; failed writes keep the notice.
    const acknowledged = await ackFreeTierIntro(ctx)

    if (owner !== lifecycle.current) {
      return
    }

    if (!acknowledged) {
      exitPending.current = false

      return
    }

    exit(() => {
      clearFreeTierIntro()
      after?.()
    })
  }

  useEffect(() => {
    if (enabled || onboarding.requested) {
      void refreshOnboarding(ctx)
    }
  }, [ctx, enabled, onboarding.requested])

  // The boot bootstrap re-announces `setup.ready` when a background retry of
  // the free-tier set-up succeeds after a failed first attempt. A picker that
  // is up only because that set-up failed re-checks readiness and gives way
  // on its own. An untouched picker only: a manual open, a provider flow in
  // progress, or the API-key form (which leaves the flow idle while the user
  // types) is left alone, and the check is repeated after the readiness
  // round so a key form opened in the meantime survives too.
  useEffect(
    () =>
      $setupReadyTick.listen(() => {
        const untouched = () => {
          const current = $desktopOnboarding.get()

          return (
            // `!== true` rather than `=== false`: an UNRESOLVED readiness state
            // (a boot round whose probes both timed out) is left at `null`
            // instead of being written down as unconfigured, and it needs this
            // tick to settle too — otherwise the overlay sits on its
            // "starting" header with nothing left to re-check it.
            !current.manual &&
            current.configured !== true &&
            current.flow.status === 'idle' &&
            current.mode === 'oauth' &&
            !current.localEndpoint
          )
        }

        if (untouched()) {
          void refreshOnboarding(ctx, untouched)
        }
      }),
    [ctx]
  )
  const freeTierStatus = useStore($freeTierStatus)
  const firstRunSetup = useStore($firstRunSetupVisible)
  const setupFailure = !onboarding.manual ? freeTierSetupFailure(freeTierStatus) : null

  // When the Providers settings page asked to connect a specific provider, the
  // store stashed its id. Once the provider list has loaded and we're back at
  // an idle picker, launch that exact OAuth flow so the user lands directly in
  // sign-in instead of the picker they just came from.
  useEffect(() => {
    if (!onboarding.manual || onboarding.providers === null || onboarding.flow.status !== 'idle') {
      return
    }

    const pendingId = peekPendingProviderOAuth()

    if (!pendingId) {
      return
    }

    const provider = onboarding.providers.find(p => p.id === pendingId)

    if (provider) {
      // Only clear once we've committed to launching it, so a failed/empty
      // provider fetch doesn't silently drop the hand-off.
      clearPendingProviderOAuth()
      void startProviderOAuth(provider, ctx)
    } else if (onboarding.providers.length > 0) {
      // The list loaded but the id isn't a real provider — drop the stale
      // hand-off. An empty list means the fetch isn't ready yet, so keep it
      // and let a later refresh retry.
      clearPendingProviderOAuth()
    }
  }, [ctx, onboarding.flow.status, onboarding.manual, onboarding.providers])

  // First-run install owns the window; on Windows 11 glass this layer would show through it.
  if (firstRunSetup && !onboarding.manual) {
    return null
  }

  if (boot.offlineMode && !onboarding.manual) {
    return null
  }

  if (!onboarding.manual && onboardingSurfaceActive()) {
    return null
  }

  // Mount from frame 1 so we replace the boot overlay seamlessly. The
  // configured field stays null until the runtime check resolves; only then
  // do we know whether to dismiss (true) or surface the picker (false).
  // EXCEPTION: manual mode (user opened the selector from a working app to
  // add/switch a provider) shows the overlay regardless of configured state.
  if (onboarding.configured === true && !onboarding.manual && !onboarding.freeTierReady) {
    return null
  }

  // The user chose "I'll choose a provider later" on first run. Stay out of the
  // way on every subsequent launch — they re-enter via Settings → Providers
  // (manual mode), which sets manual=true and bypasses this gate.
  // `requested` also outranks the skip: it is only ever set when the user hit a
  // REAL credential wall (the submit-time deferred warning, a stream that
  // reported a provider setup error), never by a passive readiness round. Now
  // that the skip is durable, without this a genuinely broken provider could
  // leave the user with a prompt that silently refuses to send and no picker.
  if (onboarding.firstRunSkipped && !onboarding.requested && !onboarding.manual && !onboarding.freeTierReady) {
    return null
  }

  const { flow } = onboarding
  // Show the launch reason only when it's a meaningful, caller-supplied prompt —
  // suppress the generic defaults (useless noise) and provider-setup errors
  // (those are surfaced by FlowPanel, not as a banner).
  const rawReason = onboarding.reason?.trim() || null

  // When the free tier itself failed to set up, its own notice explains the
  // picker; the runtime check's technical reason ("No usable credentials
  // found for nous.") would only restate it in the wrong words.
  const reason =
    rawReason &&
    !setupFailure &&
    !isProviderSetupErrorMessage(rawReason) &&
    rawReason !== DEFAULT_ONBOARDING_REASON &&
    rawReason !== DEFAULT_MANUAL_ONBOARDING_REASON
      ? rawReason
      : null

  // In manual mode the app is already configured, so the flow is "ready"
  // immediately — no runtime gate needed. Otherwise wait for the readiness
  // check (configured === false) before showing the picker.
  // The free-tier intro owns the overlay while it is up: the app is already
  // configured, so there is no picker to show and no runtime gate to wait on.
  // A manual open (the user asked for the picker) outranks it.
  const freeTierIntro = onboarding.freeTierReady && !onboarding.manual && flow.status === 'idle'
  const ready = freeTierIntro || onboarding.manual || (enabled && onboarding.configured === false)
  const showPicker = !freeTierIntro && flow.status === 'idle'
  const confirming = flow.status === 'confirming_model' || freeTierIntro
  const recovery = onboarding.requested && !onboarding.manual
  const flowOwnsHeading = ready && !showPicker && !confirming

  const title = confirming
    ? t.onboarding.readyTitle
    : onboarding.manual
      ? t.onboarding.manualTitle
      : recovery
        ? t.onboarding.recoveryTitle
        : t.onboarding.welcomeTitle

  const description = confirming
    ? t.onboarding.readyDesc
    : onboarding.manual
      ? t.onboarding.manualDesc
      : recovery
        ? t.onboarding.recoveryDesc
        : t.onboarding.welcomeDesc

  return (
    <div
      className="aro-setup-surface z-(--z-onboarding)"
      data-leaving={leaving || undefined}
      data-manual={onboarding.manual || recovery || undefined}
      inert={leaving || undefined}
    >
      <SetupFrame
        action={
          onboarding.manual ? (
            <Button aria-label={t.common.close} onClick={() => closeManualOnboarding()} size="icon-sm" variant="ghost">
              <Codicon name="close" size="1rem" />
            </Button>
          ) : undefined
        }
        description={showPicker && ready && !recovery && !onboarding.manual ? undefined : description}
        resizeWindow={ready && !onboarding.manual && !recovery}
        stage={confirming || projectStep ? 'workspace' : 'provider'}
        title={
          projectStep ||
          flowOwnsHeading ||
          onboarding.mode === 'apikey' ||
          (showPicker && ready && !recovery && !onboarding.manual)
            ? ''
            : title
        }
      >
        <div className="grid gap-4">
          {reason ? <ReasonNotice reason={reason} /> : null}
          {projectStep ? (
            <ProjectStep onDone={finalizeOnboarding} />
          ) : ready ? (
            freeTierIntro ? (
              <FreeTierReadyPanel leaving={leaving} onDismiss={dismissFreeTierIntro} />
            ) : showPicker ? (
              <Picker ctx={ctx} />
            ) : (
              <FlowPanel
                ctx={ctx}
                flow={flow}
                leaving={leaving}
                nextLabel={!onboarding.manual && !onboarding.requested ? t.common.continue : undefined}
                onBegin={() =>
                  !onboarding.manual && !onboarding.requested ? setProjectStep(true) : finalizeOnboarding()
                }
              />
            )
          ) : (
            <Preparing boot={boot} />
          )}
        </div>
      </SetupFrame>
    </div>
  )
}

/**
 * The one-time free-tier welcome, shown when the free tier is what serves this
 * user. Bare and centered like the model-confirm screen it stands in for: this
 * IS their "you're in" moment, so it names the route, its model and its price,
 * and offers the two ways out of it (a real account, or a provider of their
 * own) without making either the default.
 */
function FreeTierReadyPanel({
  leaving,
  onDismiss
}: {
  leaving: boolean
  onDismiss: (after?: () => void) => Promise<void>
}) {
  const { t } = useI18n()
  const copy = t.freeTier

  return (
    <div className="grid place-items-center gap-7 py-6 text-center">
      <h2 className="text-aro-lg font-semibold">{copy.readyTitle}</h2>

      <div
        className={cn(
          'grid justify-items-center gap-1.5',
          leaving ? 'opacity-0 saturate-0' : 'opacity-100 saturate-100'
        )}
      >
        <div className="flex items-center gap-2">
          <span className="text-aro-xs text-muted-foreground">
            {t.onboarding.defaultModel}
          </span>
          <Badge size="xs" variant="success">
            {t.onboarding.freeTier}
          </Badge>
        </div>
        <p className="font-mono text-base">{FREE_TIER_MODEL}</p>
        <p className="font-mono text-xs text-muted-foreground">{copy.readyCaption}</p>
      </div>

      <div
        className={cn('grid justify-items-center gap-2', leaving ? 'opacity-0 saturate-0' : 'opacity-100 saturate-100')}
      >
        <Button onClick={() => void onDismiss()} type="button">
          {copy.begin}
        </Button>
        <Button onClick={() => void onDismiss(() => openFreeTierSignIn())} size="xs" type="button" variant="text">
          {copy.signInInstead}
        </Button>
        <Button
          onClick={() => void onDismiss(() => startManualOnboarding(null))}
          size="xs"
          type="button"
          variant="text"
        >
          {copy.otherProviders}
        </Button>
      </div>
    </div>
  )
}

// The launch reason is a prompt ("why am I seeing this"), not an error. Only
// rendered for meaningful caller-supplied reasons (defaults are filtered out
// upstream), so it never shows the generic "no provider configured" noise.
function ReasonNotice({ reason }: { reason: string }) {
  return (
    <div className="rounded-overlay border border-(--ui-stroke-tertiary) bg-(--ui-bg-tertiary)/40 px-4 py-3 text-sm text-muted-foreground">
      {reason}
    </div>
  )
}

function Preparing({ boot }: { boot: DesktopBootState }) {
  const { t } = useI18n()
  const progress = Math.max(2, Math.min(100, Math.round(boot.progress)))
  const hasError = Boolean(boot.error)
  const installing = boot.phase.startsWith('runtime.')

  return (
    <div className="aro-setup-progress" role="status">
      <p className="text-sm text-muted-foreground">
        {installing ? t.onboarding.preparingInstall : t.onboarding.starting}
      </p>
      <Progress
        aria-label={installing ? t.onboarding.preparingInstall : t.onboarding.starting}
        destructive={hasError}
        size="lg"
        value={progress / 100}
      />
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="truncate">{boot.message}</span>
        <span>{progress}%</span>
      </div>
      {hasError ? <p className="text-xs text-destructive">{boot.error}</p> : null}
    </div>
  )
}

export function Picker({ ctx }: { ctx: OnboardingContext }) {
  const { t } = useI18n()
  const { localEndpoint, manual, mode, providers, requested } = useStore($desktopOnboarding)

  // A remount mid-setup (mode still 'local') returns to the local setup.
  const [screen, setScreen] = useState<'welcome' | 'accounts' | 'key' | 'local'>(
    manual || requested ? 'accounts' : mode === 'local' ? 'local' : 'welcome'
  )

  const ordered = useMemo(() => (providers ? sortProviders(providers) : []), [providers])

  const apiKeyOptions = useApiKeyCatalog(ctx.scope)

  const back = () => {
    setOnboardingMode('oauth')
    setScreen('welcome')
  }

  const openKey = () => {
    setOnboardingMode('apikey')
    setScreen('key')
  }

  const leaveOnboarding = useCallback(() => {
    setOnboardingMode('oauth')

    if (manual) {
      closeManualOnboarding()
    } else {
      dismissFirstRunOnboarding()
    }
  }, [manual])

  const openLocalSettings = useCallback(() => {
    leaveOnboarding()
    window.location.hash = '#/settings?tab=providers&pview=local'
  }, [leaveOnboarding])

  // Local-first: the one-click local setup runs here and ends in a new chat.
  // 'local' keeps the setup.ready tick from ending onboarding mid-download.
  const openLocalModels = () => {
    setOnboardingMode('local')
    setScreen('local')
  }

  if (screen === 'local') {
    return <OnboardingLocalSetup onBack={back} onFinish={leaveOnboarding} onOpenSettings={openLocalSettings} />
  }

  if (localEndpoint || screen === 'key' || (manual && mode === 'apikey')) {
    return (
      <ApiKeyForm
        canGoBack={!localEndpoint}
        compact
        initialEnvKey={localEndpoint ? 'OPENAI_BASE_URL' : undefined}
        onBack={back}
        onSave={(envKey, value, name, apiKey, modelName) =>
          saveOnboardingApiKey(envKey, value, name, ctx, apiKey, modelName)
        }
        options={apiKeyOptions}
        profile={ctx.scope?.profile || ctx.profile || undefined}
        secondaryAction={manual ? undefined : <ChooseLaterLink />}
      />
    )
  }

  // Local-first: where the local-models surfaces exist, running a model on this
  // machine is the first choice; cloud sign-in and API keys come after it.
  const localFirst = $localModelsEnabled.get()

  if (screen === 'welcome' && !manual && !requested) {
    const plans = ordered.filter(p => p.id in t.onboarding.planRows)

    return (
      <div className="aro-setup-accounts">
        <div className="aro-setup-copy aro-setup-welcome">
          <h1>{t.onboarding.welcomeTitle}</h1>
          <p>{t.onboarding.signInDesc}</p>
        </div>
        <div className="aro-setup-rows">
          {providers === null ? <Status>{t.onboarding.lookingUpProviders}</Status> : null}
          {plans.map((provider, index) => {
            const row = t.onboarding.planRows[provider.id]

            return (
              <SetupRow
                badge={index === 0 ? t.onboarding.recommended : undefined}
                description={row.description}
                key={provider.id}
                onClick={() => void startProviderOAuth(provider, ctx)}
                title={row.title}
              />
            )
          })}
          <SetupRow description={t.onboarding.apiKeyPitch} onClick={openKey} title={t.onboarding.welcomeApiKey} />
          {localFirst ? (
            <SetupRow
              description={t.onboarding.localModelsPitch}
              onClick={openLocalModels}
              title={t.onboarding.welcomeLocal}
            />
          ) : null}
          <SetupRow
            description={t.onboarding.moreProvidersDesc}
            onClick={() => setScreen('accounts')}
            title={t.onboarding.moreProviders}
          />
        </div>
        <div className="aro-setup-actions">
          <button className="aro-setup-back" onClick={() => dismissFirstRunOnboarding()} type="button">
            {t.onboarding.chooseLater}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className="aro-setup-accounts"
      onKeyDown={event => {
        if (event.key === 'Escape' && !manual) {
          back()
        }
      }}
    >
      {!manual && !requested ? (
        <div className="aro-setup-copy">
          <h1>{t.freeTier.signIn}</h1>
        </div>
      ) : null}
      {providers === null ? (
        <Status>{t.onboarding.lookingUpProviders}</Status>
      ) : (
        <div className="mt-4 max-h-56 overflow-auto">
          {localFirst ? <LocalModelsProviderRow onClick={openLocalModels} /> : null}
          {ordered.map(provider => (
            <ProviderRow key={provider.id} onSelect={p => void startProviderOAuth(p, ctx)} provider={provider} />
          ))}
        </div>
      )}
      <div className="aro-setup-actions">
        <Button className="aro-setup-secondary" onClick={openKey}>
          {t.onboarding.haveApiKey}
        </Button>
        {!manual ? (
          <button className="aro-setup-back" onClick={back} type="button">
            {t.common.back}
          </button>
        ) : null}
      </div>
    </div>
  )
}

// "I'll choose a provider later" — dismisses the first-run picker and persists
// the skip so it never re-nags. The user connects a provider any time from
// Settings → Providers. Rendered only on the unconfigured first-run flow.
function ChooseLaterLink() {
  const { t } = useI18n()

  return (
    <Button
      className="aro-setup-secondary"
      onClick={() => dismissFirstRunOnboarding()}
      type="button"
      variant="secondary"
    >
      {t.onboarding.chooseLater}
    </Button>
  )
}

/** One full-width choice on the first-run screens: title, one line of help, optional badge. */
export function SetupRow({
  autoFocus,
  badge,
  description,
  onClick,
  title
}: {
  autoFocus?: boolean
  badge?: string
  description: string
  onClick: () => void
  title: string
}) {
  const descriptionId = useId()

  // Named by its title alone (tests and screen readers); the description is read as its description.
  return (
    <button
      aria-describedby={descriptionId}
      aria-label={title}
      autoFocus={autoFocus}
      className="aro-setup-row"
      onClick={onClick}
      type="button"
    >
      <span className="aro-setup-row-text">
        <strong>
          {title}
          {badge ? <span className="aro-setup-row-badge">{badge}</span> : null}
        </strong>
        <small id={descriptionId}>{description}</small>
      </span>
      <ChevronRight aria-hidden="true" className="size-4" />
    </button>
  )
}

// Presentational two-column key picker. Onboarding feeds it its curated
// options + a ctx-bound save; the Providers settings page feeds it the full
// provider catalog + a setEnvVar-backed save (plus `isSet`/`onClear` so it can
// double as a manage surface). Keep it free of store/ctx coupling so both
// surfaces render the identical form.
export function ApiKeyForm({
  canGoBack,
  compact = false,
  secondaryAction,
  initialEnvKey,
  isSet,
  onBack,
  onClear,
  onSave,
  options = API_KEY_OPTIONS,
  profile,
  redactedValue
}: {
  canGoBack: boolean
  compact?: boolean
  secondaryAction?: React.ReactNode
  /** Preselect a specific option by env key (e.g. 'OPENAI_BASE_URL' to land on
   *  the local / custom endpoint form). Falls back to the first option. */
  initialEnvKey?: string
  isSet?: (envKey: string) => boolean
  onBack: () => void
  onClear?: (envKey: string) => void
  onSave: (
    envKey: string,
    value: string,
    name: string,
    apiKey?: string,
    modelName?: string
  ) => Promise<{ message?: string; needsModelInput?: boolean; ok: boolean }>
  options?: ApiKeyOption[]
  profile?: string
  redactedValue?: (envKey: string) => null | string | undefined
}) {
  const { t } = useI18n()

  const [option, setOption] = useState<ApiKeyOption>(() => options.find(o => o.envKey === initialEnvKey) ?? options[0])

  const [value, setValue] = useState('')
  // Optional endpoint API key, only used by the local / custom endpoint option
  // (whose `value` is the base URL). Cleared whenever the option changes.
  const [localKey, setLocalKey] = useState('')
  // Optional manual model name, only used by the local / custom endpoint
  // option when the previous probe came back with zero /v1/models entries.
  // The input is hidden until the save call asks for it (needsModelInput), so
  // the happy path (discovery finds a model) stays uncluttered.
  const [modelName, setModelName] = useState('')
  const [showModelInput, setShowModelInput] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<null | string>(null)
  // `options` can change at runtime when callers filter the catalog (e.g. the
  // Providers page wiring its search into this grid). Keep the selection valid
  // by snapping back to the first remaining option when the current one drops.
  useEffect(() => {
    if (options.length > 0 && !options.some(o => o.envKey === option.envKey)) {
      setOption(options[0])
      setValue('')
      setLocalKey('')
      setModelName('')
      setShowModelInput(false)
      setError(null)
    }
  }, [option.envKey, options])
  // The catalog grid can be tall, leaving the entry field far below the fold.
  // On selection we scroll the field into view and focus it so it's always
  // obvious where to paste next.
  const entryRef = useRef<HTMLDivElement>(null)

  const pick = (o: ApiKeyOption) => {
    setOption(o)
    setValue('')
    setLocalKey('')
    setModelName('')
    setShowModelInput(false)
    setError(null)
    requestAnimationFrame(() => {
      if (!compact) {
        entryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }

      entryRef.current?.querySelector('input')?.focus({ preventScroll: compact })
    })
  }

  const isLocal = option.envKey === 'OPENAI_BASE_URL'

  const openAiVault = useWindowsProviderVault({
    varKey: option.envKey,
    profile,
    enabled: option.envKey === 'OPENAI_API_KEY'
  })

  const isWindowsVault = option.envKey === 'OPENAI_API_KEY' && openAiVault.supported
  const alreadySet = isWindowsVault ? openAiVault.configured : (isSet?.(option.envKey) ?? false)
  // When set, surface the backend's redacted value (e.g. "sk-12…wxyz") as the
  // placeholder so users can eyeball that the right key is in place.
  const currentRedacted = !isWindowsVault && alreadySet ? (redactedValue?.(option.envKey) ?? null) : null

  // Only require a non-empty value — no length/format validation, so a short
  // or unusual key can't block the user from continuing. When the manual model
  // input is showing, also require it to be filled (a saved endpoint without a
  // model is still broken from the runtime's POV).
  const canSave = isWindowsVault
    ? true
    : !openAiVault.checking && value.trim().length >= 1 && (!isLocal || !showModelInput || modelName.trim().length >= 1)

  const optionCopy = t.onboarding.apiKeyOptions[option.id]
  const optionDescription = optionCopy?.description ?? option.description

  const submit = async () => {
    if (!canSave || saving || openAiVault.busy) {
      return
    }

    setSaving(true)
    setError(null)

    if (isWindowsVault) {
      if (!openAiVault.configured) {
        const outcome = await openAiVault.promptSet()

        if (outcome !== 'saved') {
          setSaving(false)

          return
        }
      }

      const result = await onSave(option.envKey, '__WIN_VAULT__', option.name)

      if (!result.ok) {
        setError(result.message ?? t.onboarding.couldNotSave)
      }

      setSaving(false)

      return
    }

    // The vault status may not have been known when the field showed: ask again before a
    // plaintext OpenAI key is written, so it cannot bypass the Windows vault.
    if (option.envKey === 'OPENAI_API_KEY') {
      const vaultSupported = await openAiVault.checkSupport()

      if (vaultSupported !== false) {
        if (vaultSupported === null) {
          setError(t.onboarding.couldNotSave)
        }

        setSaving(false)

        return
      }
    }

    const result = await onSave(
      option.envKey,
      value,
      option.name,
      isLocal ? localKey : undefined,
      isLocal && showModelInput ? modelName : undefined
    )

    if (result.ok) {
      setValue('')
      setLocalKey('')
      setModelName('')
      setShowModelInput(false)
    } else {
      setError(result.message ?? t.onboarding.couldNotSave)

      // The save handler asks the wizard to reveal a manual model-name input
      // when the endpoint didn't enumerate any models at /v1/models — the path
      // for OpenAI-compatible SaaS (Cohere, auth-gated gateways, …) that
      // doesn't serve a discovery catalog in the OpenAI shape.
      if (result.needsModelInput) {
        setShowModelInput(true)
      }
    }

    setSaving(false)
  }

  if (compact) {
    return (
      <>
        <div className="aro-setup-copy">
          <h1>{t.onboarding.keyTitle}</h1>
          <p>{t.onboarding.keyDescription}</p>
          <div className="aro-setup-provider-control">
            <Select
              onValueChange={key => {
                const next = options.find(o => o.envKey === key)

                if (next) {
                  pick(next)
                }
              }}
              value={option.envKey}
            >
              <SelectTrigger aria-label={t.onboarding.providerSelect} className="aro-setup-provider-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-(--z-onboarding-popover)">
                {options.map(o => (
                  <SelectItem key={o.envKey} value={o.envKey}>
                    {o.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="aro-setup-key-entry" data-local={isLocal || undefined} ref={entryRef}>
          {isWindowsVault ? (
            <WindowsVaultKeyControl showRemove={false} vault={openAiVault} />
          ) : (
            <Input
              aria-label={isLocal ? option.name : t.onboarding.pasteApiKey}
              autoComplete="off"
              autoFocus
              onChange={e => setValue(e.target.value)}
              onKeyDown={e => isSubmitEnter(e) && void submit()}
              placeholder={option.placeholder || t.onboarding.pasteApiKey}
              type={isLocal ? 'text' : 'password'}
              value={value}
            />
          )}
          {isLocal ? (
            <Input
              aria-label={t.onboarding.localApiKeyPlaceholder}
              autoComplete="off"
              onChange={e => setLocalKey(e.target.value)}
              placeholder={t.onboarding.localApiKeyPlaceholder}
              type="password"
              value={localKey}
            />
          ) : null}
          {isLocal && showModelInput ? (
            <Input
              autoFocus
              onChange={e => setModelName(e.target.value)}
              placeholder={t.onboarding.localModelNamePlaceholder}
              value={modelName}
            />
          ) : null}
          {error ? (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          {option.docsUrl ? (
            <div className="text-right">
              <DocsLink href={option.docsUrl}>{t.onboarding.getKey}</DocsLink>
            </div>
          ) : null}
        </div>
        <div className="aro-setup-actions">
          <Button className="aro-setup-primary" disabled={!canSave || saving} onClick={() => void submit()}>
            {saving ? t.onboarding.connecting : t.onboarding.saveContinue}
          </Button>
          {secondaryAction}
          {canGoBack ? (
            <button className="aro-setup-back" onClick={onBack} type="button">
              {t.onboarding.backToSignIn}
            </button>
          ) : null}
        </div>
      </>
    )
  }

  return (
    <div className="grid gap-4">
      {canGoBack ? (
        <Button className="-mt-1 self-start font-medium" onClick={onBack} size="xs" type="button" variant="text">
          <ChevronLeft className="size-3" />
          {t.onboarding.backToSignIn}
        </Button>
      ) : null}

      <div className="grid max-h-[42dvh] gap-2 overflow-y-auto p-1 sm:grid-cols-2">
        {options.map(o => (
          <button
            className={cn(
              'rounded-overlay border bg-background/60 p-3 text-left transition hover:bg-accent/50',
              option.envKey === o.envKey ? 'border-primary ring-2 ring-primary/20' : 'border-transparent'
            )}
            key={o.envKey}
            onClick={() => pick(o)}
            type="button"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{o.name}</span>
              {isSet?.(o.envKey) ? <Check className="size-3.5 text-muted-foreground" /> : null}
            </div>
            {(t.onboarding.apiKeyOptions[o.id]?.short ?? o.short) ? (
              <p className="mt-1 text-xs text-muted-foreground">{t.onboarding.apiKeyOptions[o.id]?.short ?? o.short}</p>
            ) : null}
          </button>
        ))}
      </div>

      <div className="grid scroll-mt-4 gap-2" ref={entryRef}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm leading-6 text-muted-foreground">{optionDescription}</p>
          {option.docsUrl ? <DocsLink href={option.docsUrl}>{t.onboarding.getKey}</DocsLink> : null}
        </div>
        {isWindowsVault ? (
          <WindowsVaultKeyControl showRemove={false} vault={openAiVault} />
        ) : (
          <Input
            autoComplete="off"
            autoFocus
            className="font-mono"
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => isSubmitEnter(e) && void submit()}
            placeholder={
              currentRedacted ??
              (alreadySet ? t.onboarding.replaceCurrent : option.placeholder || t.onboarding.pasteApiKey)
            }
            type={isLocal ? 'text' : 'password'}
            value={value}
          />
        )}
        {isLocal ? (
          <Input
            autoComplete="off"
            className="font-mono"
            onChange={e => setLocalKey(e.target.value)}
            onKeyDown={e => isSubmitEnter(e) && void submit()}
            placeholder={t.onboarding.localApiKeyPlaceholder}
            type="password"
            value={localKey}
          />
        ) : null}
        {isLocal && showModelInput ? (
          <Input
            autoComplete="off"
            autoFocus
            className="font-mono"
            onChange={e => setModelName(e.target.value)}
            onKeyDown={e => isSubmitEnter(e) && void submit()}
            placeholder={t.onboarding.localModelNamePlaceholder}
            value={modelName}
          />
        ) : null}
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          {alreadySet && onClear ? (
            <Button onClick={() => onClear(option.envKey)} size="sm" variant="ghost">
              {t.common.remove}
            </Button>
          ) : null}
        </div>
        <Button disabled={!canSave || saving} onClick={() => void submit()}>
          {saving ? <Loader2 className="animate-spin" /> : <KeyRound />}
          {saving ? t.onboarding.connecting : alreadySet ? t.onboarding.update : t.common.connect}
        </Button>
      </div>
    </div>
  )
}
