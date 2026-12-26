import { useStore } from '@nanostores/react'
import type * as React from 'react'
import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router'

import { PageLoader } from '@/components/page-loader'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SearchField } from '@/components/ui/search-field'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { HermesGateway, ProfileScope } from '@/hermes'
import { useI18n } from '@/i18n'
import { Check, ChevronDown, type IconComponent, LayoutDashboard, Wrench } from '@/lib/icons'
import { queryClient } from '@/lib/query-client'
import { invalidateSlashCompletions } from '@/lib/slash-completion-cache'
import { cn } from '@/lib/utils'
import { $gateway } from '@/store/gateway'
import { HUB_SOURCES_KEY, OFFICIAL_SKILLS_KEY } from '@/store/hub-actions'
import { openPluginInstallRequest } from '@/store/plugin-install-request'
import { $activeGatewayProfile, normalizeProfileKey } from '@/store/profile'

import { useRefreshHotkey } from '../hooks/use-refresh-hotkey'
import { useRouteEnumParam } from '../hooks/use-route-enum-param'
import { PanelEmpty } from '../overlays/panel'
import { PageSearchShell } from '../page-search-shell'
import { CAPABILITIES_ROUTE } from '../routes'
import type { SetStatusbarItemGroup } from '../shell/statusbar-controls'

import { BrowsePage } from './browse/browse-page'
import { type CatalogItem, type ItemKind, type Job, JOBS } from './browse/catalog'
import { JOB_ICONS } from './browse/catalog-row'
import { AddServerDialog } from './connectors/add-dialog'
import { ConnectorsTab } from './connectors/connectors-tab'
import { useMcpServers } from './mcp/use-mcp-servers'
import { PluginsTab } from './plugins/plugins-tab'
import { profileParam } from './plugins/use-plugin-packages'
import { CapabilityScopeSelector, useCapabilityScope } from './scope-selector'
import { SKILLS_QUERY_KEY, useSkillsQuery } from './skills/skills-data'
import { SkillsTab } from './skills/skills-tab'
import { refreshToolCalls } from './toolsets/tool-calls'
import { TOOLSETS_QUERY_KEY, useToolsetsQuery } from './toolsets/toolsets-data'
import { ToolsetsTab } from './toolsets/toolsets-tab'

// 'browse', 'yours' and each job are catalogue views; the rest are the full
// controls for one type. Legacy `?tab=hub` links fall back to 'browse', where
// the Skills Hub is now searched along with everything else.
const CAPABILITY_MODES = ['browse', 'yours', 'skills', 'connectors', 'plugins', 'toolsets', ...JOBS] as const

type CapabilityMode = (typeof CAPABILITY_MODES)[number]

const MANAGE_MODE = { all: 'yours', connector: 'connectors', plugin: 'plugins', skill: 'skills' } as const

const isJob = (mode: CapabilityMode): mode is Job => (JOBS as readonly string[]).includes(mode)

const isManageMode = (mode: CapabilityMode) =>
  mode === 'yours' || mode === 'skills' || mode === 'connectors' || mode === 'plugins'

interface CapabilitiesViewProps extends React.ComponentProps<'section'> {
  setStatusbarItemGroup?: SetStatusbarItemGroup
  /** Embedded mode (plugin dialogs — e.g. Bot Mode's Advanced section): tab
   *  state lives in local React state instead of the route's `?tab=` param,
   *  so an embedding dialog never fights the page router. */
  embedded?: boolean
  /** Pin the WHOLE view to one profile: the scope selector is hidden and
   *  every tab reads/writes THAT profile. This is the plugin door — Bot Mode
   *  renders the real Capabilities surface pinned to a bot. */
  fixedProfile?: string
  /** Pin the view to a REGISTERED gateway connection alongside `fixedProfile`:
   *  every read/write routes to that machine's backend instead of the active
   *  gateway. `''`/`'local'` mean the local pool. This is Bot Mode's
   *  remote-target door — a bot living on another registered gateway gets the
   *  live surface pointed at ITS backend. Ignored without `fixedProfile`. */
  fixedConnection?: string
}

/** The Plugins page: one search, a rail of jobs, and one filter by type. The
 *  catalogue answers "what can I add"; choosing a type under Yours opens that
 *  type's full controls. Scope (profile / connection) governs all of it. */
export function CapabilitiesView({
  embedded = false,
  fixedConnection,
  fixedProfile,
  setStatusbarItemGroup: _setStatusbarItemGroup,
  ...props
}: CapabilitiesViewProps) {
  const { t } = useI18n()
  // Both hooks run unconditionally (rules of hooks); embedded picks the local
  // one so tab clicks inside a dialog don't rewrite the page URL.
  const routeTab = useRouteEnumParam('tab', CAPABILITY_MODES, 'browse')
  const localTab = useState<CapabilityMode>('browse')
  const [mode, setMode] = embedded ? localTab : routeTab
  const gateway = useStore($gateway)
  const activeProfile = useStore($activeGatewayProfile)
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | ItemKind>('all')
  const [initialSkill, setInitialSkill] = useState<null | string>(null)

  const scope = useCapabilityScope({ fixedConnection, fixedProfile })

  const { data: skills, isError: skillsFailed, error: skillsError } = useSkillsQuery(scope.profile)
  const { data: toolsets, isError: toolsetsFailed } = useToolsetsQuery(scope.profile)

  const refreshCapabilities = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: SKILLS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: TOOLSETS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: OFFICIAL_SKILLS_KEY }),
      queryClient.invalidateQueries({ queryKey: HUB_SOURCES_KEY })
    ])

    invalidateSlashCompletions()

    void refreshToolCalls(scope.profile)
  }, [scope.profile])

  useRefreshHotkey(refreshCapabilities)

  // Only the two installed lists wait here; the catalogue shows what it has as it arrives.
  const gated = mode === 'toolsets' || mode === 'skills'
  const pending = gated && !(skills && toolsets)

  const loadGate = !pending ? null : skillsFailed || toolsetsFailed ? (
    <PanelEmpty
      action={
        <Button onClick={() => void refreshCapabilities()} size="sm">
          {t.skills.refresh}
        </Button>
      }
      description={skillsError instanceof Error ? skillsError.message : undefined}
      icon="error"
      title={t.skills.skillsLoadFailed}
    />
  ) : (
    <PageLoader label={t.skills.loading} />
  )

  // A new task runs on the active profile, so it can only start from that profile's page.
  const canStartTask =
    !embedded && !scope.crossBackend && normalizeProfileKey(profileParam(scope.profile)) === normalizeProfileKey(activeProfile)

  const manage = (item: CatalogItem) => {
    if (item.kind === 'plugin' && !embedded) {
      navigate(`${CAPABILITIES_ROUTE}?tab=plugins&plugin=${encodeURIComponent(item.name)}`)

      return
    }

    setInitialSkill(item.skill?.name ?? null)
    setKind(item.kind)
    setMode(MANAGE_MODE[item.kind])
  }

  // Leaving a type's controls for the catalogue keeps the type picked, and back.
  const shownKind = mode === 'skills' ? 'skill' : mode === 'connectors' ? 'connector' : mode === 'plugins' ? 'plugin' : kind

  const pickKind = (next: 'all' | ItemKind) => {
    setKind(next)

    if (isManageMode(mode)) {
      setMode(MANAGE_MODE[next])
    }
  }

  const pickView = (next: CapabilityMode) => {
    setKind(shownKind)
    setMode(next === 'yours' ? MANAGE_MODE[shownKind] : next)
  }

  // The field asks "what do you want to do", so it searches everything, or everything you
  // have when under Yours. The lists of skills and tools filter in place.
  const search = (next: string) => {
    setQuery(next)

    if (next.trim() && isJob(mode)) {
      setMode('browse')
    } else if (next.trim() && (mode === 'connectors' || mode === 'plugins')) {
      setKind(shownKind)
      setMode('yours')
    }
  }

  const content = () => {
    switch (mode) {
      case 'connectors':
        return (
          // The gateway instance backs ONLY the live `reload.mcp` RPC, and it is the
          // ACTIVE gateway's socket — for a scope pinned to a different backend
          // config edits still apply on that backend's next session.
          <ConnectorsTab
            gateway={scope.crossBackend ? null : gateway}
            installedOnly
            key={`connectors-${scope.key}`}
            profile={scope.profile}
          />
        )

      case 'plugins':
        return (
          <PluginsTab
            key={`plugins-${scope.key}`}
            profile={scope.profile}
            scopeLabel={scope.label}
            scopeSelector={scope.options.length > 1 ? <CapabilityScopeSelector compact scope={scope} /> : undefined}
          />
        )

      case 'skills':
        return (
          loadGate ?? (
            <SkillsTab
              initialSkill={initialSkill}
              key={`skills-${scope.key}-${initialSkill ?? ''}`}
              onRefresh={() => void refreshCapabilities()}
              profile={scope.profile}
              query={query}
              skills={skills ?? []}
            />
          )
        )

      case 'toolsets':
        return (
          loadGate ?? (
            <ToolsetsTab key={`toolsets-${scope.key}`} profile={scope.profile} query={query} toolsets={toolsets ?? []} />
          )
        )

      default:
        return (
          <BrowsePage
            canStartTask={canStartTask}
            gateway={scope.crossBackend ? null : gateway}
            key={`browse-${scope.key}`}
            kind={kind}
            onManage={manage}
            onQueryChange={setQuery}
            onRefresh={() => void refreshCapabilities()}
            onView={pickView}
            profile={scope.profile}
            query={query}
            skills={skills}
            skillsError={skillsError}
            view={mode}
          />
        )
    }
  }

  const copy = t.pluginsPage

  const views: { icon: IconComponent; id: CapabilityMode; label: string }[] = [
    { icon: LayoutDashboard, id: 'browse', label: copy.everything },
    { icon: Check, id: 'yours', label: copy.yours },
    { icon: Wrench, id: 'toolsets', label: copy.tools },
    ...JOBS.map(job => ({ icon: JOB_ICONS[job], id: job, label: copy.jobs[job] }))
  ]

  const activeView = isManageMode(mode) ? 'yours' : mode

  return (
    <PageSearchShell
      {...props}
      fullWindow={!embedded}
      heading={embedded ? undefined : copy.title}
      onSearchChange={search}
      searchHidden
      searchPlaceholder={copy.searchPlaceholder}
      searchValue={query}
    >
      <div className="flex h-full min-h-0 flex-col @container">
        <div className="flex shrink-0 items-center gap-3 px-5 pt-1 pb-3">
          <SearchField
            aria-label={copy.searchPlaceholder}
            containerClassName="h-11 min-w-0 flex-1 rounded-panel border border-(--ui-stroke-secondary) bg-(--ui-bg-elevated) px-3"
            inputClassName="text-aro-lg"
            onChange={search}
            placeholder={copy.searchPlaceholder}
            value={query}
          />
          <AddYourOwn gateway={scope.crossBackend ? null : gateway} profile={scope.profile} />
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3 px-5 pb-2 @3xl:ps-[13.75rem]">
          <Select onValueChange={id => pickView(id as CapabilityMode)} value={activeView}>
            <SelectTrigger aria-label={copy.browseAria} className="w-48 @3xl:hidden" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {views.map(view => (
                <SelectItem key={view.id} value={view.id}>
                  {view.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {mode === 'toolsets' ? null : (
            <SegmentedControl
              onChange={pickKind}
              options={[
                { id: 'all', label: t.skills.all },
                { id: 'skill', label: copy.kinds.skill },
                { id: 'connector', label: copy.kinds.connector },
                { id: 'plugin', label: copy.kinds.plugin }
              ]}
              value={shownKind}
            />
          )}
          {mode !== 'plugins' && <CapabilityScopeSelector scope={scope} />}
        </div>
        <div className="flex min-h-0 flex-1">
          <nav
            aria-label={copy.browseAria}
            className="hidden w-[13.75rem] shrink-0 flex-col gap-0.5 overflow-y-auto px-3 pb-4 @3xl:flex"
          >
            {views.map(view => (
              <button
                aria-current={activeView === view.id ? 'page' : undefined}
                className={cn(
                  'flex min-h-8 items-center gap-2.5 rounded-control px-2 text-start text-aro-md transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
                  activeView === view.id
                    ? 'bg-(--ui-row-active-background) text-foreground'
                    : 'text-(--ui-text-secondary) hover:bg-(--ui-row-hover-background) hover:text-foreground',
                  view.id === JOBS[0] && 'mt-4'
                )}
                key={view.id}
                onClick={() => pickView(view.id)}
                type="button"
              >
                <view.icon aria-hidden className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{view.label}</span>
              </button>
            ))}
          </nav>
          <div className="min-h-0 min-w-0 flex-1">{content()}</div>
        </div>
      </div>
    </PageSearchShell>
  )
}

interface AddOwnProps {
  gateway: HermesGateway | null
  profile: ProfileScope
}

/** Something that is not in the catalogue: a connector by address, or a plugin from Git. */
function AddYourOwn({ gateway, profile }: AddOwnProps) {
  const { t } = useI18n()
  const [addingServer, setAddingServer] = useState(false)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="lg" variant="outline">
            {t.pluginsPage.addOwn}
            <ChevronDown className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setAddingServer(true)}>{t.pluginsPage.addOwnConnector}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openPluginInstallRequest({ profile: profileParam(profile), repo: '' })}>
            {t.pluginsPage.addOwnPlugin}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {addingServer ? <AddServer gateway={gateway} onClose={() => setAddingServer(false)} profile={profile} /> : null}
    </>
  )
}

function AddServer({ gateway, onClose, profile }: AddOwnProps & { onClose: () => void }) {
  const controller = useMcpServers({ gateway, profile })

  return <AddServerDialog controller={controller} onOpenChange={open => !open && onClose()} open profile={profile} />
}

// Feature-detection flag for plugins (Bot Mode): TRUE means this build's
// CapabilitiesView routes `fixedConnection` to the pinned connection's backend.
// Older builds export CapabilitiesView WITHOUT the prop — passing it there would
// silently read/write the ACTIVE gateway under the remote bot's profile name,
// which is exactly the wrong-machine bug the prop exists to prevent. A static
// property is probe-able without rendering.
CapabilitiesView.supportsFixedConnection = true as const
