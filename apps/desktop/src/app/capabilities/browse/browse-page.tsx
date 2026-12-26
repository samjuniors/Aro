import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useDebounced } from '@/app/hooks/use-debounced'
import { PanelEmpty } from '@/app/overlays/panel'
import { PageLoader } from '@/components/page-loader'
import { Button } from '@/components/ui/button'
import { ErrorBanner } from '@/components/ui/error-state'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  getOfficialSkills,
  getSkillHubSources,
  type HermesGateway,
  type ProfileScope,
  profileScopeKey,
  searchSkillsHub
} from '@/hermes'
import { useI18n } from '@/i18n'
import { HUB_SOURCES_KEY, OFFICIAL_SKILLS_KEY } from '@/store/hub-actions'
import { notifyError } from '@/store/notifications'
import type { SkillInfo } from '@/types/hermes'

import { cardKey } from '../connectors/derive'
import { GithubCard } from '../connectors/github-card'
import type { ConnectorCardModel } from '../connectors/types'
import { useConnectors } from '../connectors/use-connectors'
import { usePluginPackages } from '../plugins/use-plugin-packages'
import { useAddHubSkill } from '../skills/hub-skill'
import { toggleSkill } from '../skills/skills-data'

import {
  buildCatalog,
  type CatalogItem,
  hubItem,
  type ItemKind,
  type Job,
  JOBS,
  searchCatalog,
  startText
} from './catalog'
import { AddButton, CatalogRow } from './catalog-row'
import { ItemPanel } from './item-panel'
import { startTask } from './start-task'

const PICKS_PER_JOB = 4
const READY_PICKS = 6
const COMMUNITY_LIMIT = 35
const KINDS: readonly ItemKind[] = ['connector', 'skill', 'plugin']

/** A connector that is not simply on or available: signing in, broken, off. */
const connectorVerb = (item: CatalogItem) => (item.card && item.added ? item.card.verb : undefined)

export interface BrowsePageProps {
  /** False where a new task would run somewhere else: another profile, or inside a dialog. */
  canStartTask: boolean
  gateway: HermesGateway | null
  kind: 'all' | ItemKind
  /** Open the full controls for one installed item. */
  onManage: (item: CatalogItem) => void
  onQueryChange: (query: string) => void
  onRefresh: () => void
  onView: (view: 'browse' | 'yours' | Job) => void
  profile: ProfileScope
  query: string
  skills: SkillInfo[] | undefined
  skillsError: unknown
  /** Everything, only what is added, or one job. */
  view: 'browse' | 'yours' | Job
}

export function BrowsePage({
  canStartTask,
  gateway,
  kind,
  onManage,
  onQueryChange,
  onRefresh,
  onView,
  profile,
  query,
  skills,
  skillsError,
  view
}: BrowsePageProps) {
  const { t } = useI18n()
  const copy = t.pluginsPage
  const navigate = useNavigate()
  const scopeKey = profileScopeKey(profile)
  const [openKey, setOpenKey] = useState<null | string>(null)
  const [source, setSource] = useState('all')
  const connectors = useConnectors({ gateway, profile })
  const { packages } = usePluginPackages(profile)

  const official = useQuery({
    queryKey: [...OFFICIAL_SKILLS_KEY, scopeKey],
    queryFn: () => getOfficialSkills(profile),
    retry: false,
    staleTime: 60_000
  })

  const hub = useQuery({
    queryKey: [...HUB_SOURCES_KEY, scopeKey],
    queryFn: () => getSkillHubSources(profile),
    retry: false,
    staleTime: 60_000
  })

  const text = query.trim()
  const listRef = useRef<HTMLDivElement>(null)

  // A new search or section starts at its top, not where the last one was scrolled to.
  useEffect(() => {
    listRef.current?.scrollTo?.({ top: 0 })
  }, [kind, text, view])

  const hubQuery = useDebounced(text, 350)
  const wantsSkills = kind === 'all' || kind === 'skill'

  const hubSearch = useQuery({
    queryKey: ['skills-hub-native-search', scopeKey, hubQuery, source],
    queryFn: () => searchSkillsHub(hubQuery, source, COMMUNITY_LIMIT, profile),
    enabled: hubQuery.length > 0 && wantsSkills && view !== 'yours',
    retry: false,
    staleTime: 30_000
  })

  const catalog = useMemo(
    () =>
      buildCatalog({
        cards: connectors.cards,
        official: official.data?.skills ?? [],
        packages,
        skills: skills ?? []
      }),
    [connectors.cards, official.data, packages, skills]
  )

  const community = useMemo(() => {
    const listed = new Set(catalog.flatMap(item => (item.kind === 'skill' ? [item.name, item.identifier] : [])))
    const rows = hubQuery ? hubSearch.data?.results : hub.data?.featured
    const installed = hub.data?.installed ?? {}

    return (rows ?? [])
      .filter(row => !listed.has(row.name) && !listed.has(row.identifier) && !installed[row.identifier])
      .map(hubItem)
  }, [catalog, hub.data, hubQuery, hubSearch.data])

  const adder = useAddHubSkill(profile, skill => setOpenKey(`skill:${skill.identifier}`))

  const add = (item: CatalogItem) => {
    if (item.card) {
      connectors.runVerb(item.card)
    } else if (item.identifier) {
      void adder.add({ identifier: item.identifier, title: item.title })
    }
  }

  const isBusy = (item: CatalogItem) =>
    item.card
      ? connectors.busyKey === cardKey(item.card)
      : item.identifier !== undefined && adder.isAdding(item.identifier)

  const start = canStartTask ? (request: string) => startTask(navigate, request) : undefined
  const inKind = (item: CatalogItem) => kind === 'all' || item.kind === kind
  const shown = catalog.filter(inKind)
  const mine = shown.filter(item => item.added)
  const pool = view === 'yours' ? mine : view === 'browse' ? shown : shown.filter(item => item.job === view)
  const open = [...catalog, ...community].find(item => item.key === openKey)

  // A skill added while its panel is open becomes an installed one: keep showing it.
  const settled =
    open ?? catalog.find(item => item.skill && openKey?.startsWith('skill:') && openKey.endsWith(`/${item.name}`))

  const verbButton = (card: ConnectorCardModel, size: 'sm' | 'xs') =>
    card.verb ? (
      <Button
        loading={connectors.busyKey === cardKey(card)}
        onClick={() => connectors.runVerb(card)}
        size={size}
        variant="secondary"
      >
        {t.connectorsPage.card.verb[card.verb]}
      </Button>
    ) : null

  const toggle = (item: CatalogItem) => {
    const label = copy.toggle(item.title)

    if (item.skill) {
      const { skill } = item

      return (
        <Switch
          aria-label={label}
          checked={skill.enabled}
          onCheckedChange={next =>
            void toggleSkill(skill, next, profile).catch(err => notifyError(err, t.skills.failedToUpdate(item.title)))
          }
          size="xs"
        />
      )
    }

    const local = item.card?.ways.local

    return item.card && local?.installed && item.card.residency === 'local' && !item.card.plugin ? (
      <Switch
        aria-label={label}
        checked={local.serverEnabled ?? false}
        onCheckedChange={next => connectors.toggleServer(item.card!, next)}
        size="xs"
      />
    ) : null
  }

  const rowActions = (item: CatalogItem): ReactNode => {
    if (!item.added) {
      return <AddButton busy={isBusy(item)} item={item} onAdd={() => add(item)} />
    }

    return (
      <>
        {item.card && connectorVerb(item) ? (
          verbButton(item.card, 'xs')
        ) : item.kind === 'plugin' ? (
          <Button onClick={() => onManage(item)} size="xs" variant="ghost">
            {copy.manage}
          </Button>
        ) : item.enabled && start ? (
          <Button aria-label={copy.tryItem(item.title)} onClick={() => start(startText(item))} size="xs" variant="ghost">
            {copy.tryIt}
          </Button>
        ) : null}
        {view === 'yours' ? toggle(item) : null}
      </>
    )
  }

  const section = (id: string, title: string, items: readonly CatalogItem[], extra?: ReactNode) =>
    items.length === 0 ? null : (
      <section aria-label={title} className="grid gap-1" key={id}>
        <header className="flex min-h-8 items-center gap-2 px-2">
          <h2 className="min-w-0 flex-1 text-aro-md font-medium text-foreground">{title}</h2>
          {extra}
        </header>
        <ul className="grid gap-x-4 @2xl:grid-cols-2">
          {items.map(item => (
            <CatalogRow
              item={item}
              key={item.key}
              onOpen={() => setOpenKey(current => (current === item.key ? null : item.key))}
              selected={settled?.key === item.key}
            >
              {rowActions(item)}
            </CatalogRow>
          ))}
        </ul>
      </section>
    )

  const showAll = (count: number, target: 'yours' | Job) => (
    <Button onClick={() => onView(target)} size="xs" variant="ghost">
      {copy.showAll(count)}
    </Button>
  )

  const communitySection = section(
    'community',
    copy.community,
    wantsSkills && (view === 'browse' || text) && view !== 'yours' ? community : [],
    <Select onValueChange={setSource} value={source}>
      <SelectTrigger aria-label={t.aroHub.sourceAria} className="w-40" size="sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{t.aroHub.allSources}</SelectItem>
        {(hub.data?.sources ?? [])
          .filter(row => row.searchable !== false)
          .map(row => (
            <SelectItem key={row.id} value={row.id}>
              {row.label}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  )

  const searchResults = () => {
    const { rest, strong } = searchCatalog(pool, text)
    const missing = strong.filter(item => !item.added && item.identifier)
    const searching = hubSearch.isFetching || hubQuery !== text
    const nothing = strong.length === 0 && rest.length === 0

    return (
      <>
        {section(
          'best',
          copy.bestFor,
          strong,
          <>
            {missing.length > 1 ? (
              <Button onClick={() => missing.forEach(add)} size="xs" variant="secondary">
                {copy.addSkills(missing.length)}
              </Button>
            ) : null}
            {start ? (
              <Button onClick={() => start(text)} size="xs" variant="secondary">
                {copy.startTask}
              </Button>
            ) : null}
          </>
        )}
        {section('rest', strong.length > 0 ? copy.alsoUseful : copy.closest, rest)}
        {communitySection}
        {hubSearch.isError && wantsSkills ? (
          <p className="px-2 text-aro-sm text-(--ui-text-tertiary)">{copy.communityFailed}</p>
        ) : null}
        {hubSearch.data?.timed_out.length ? (
          <p className="px-2 text-aro-sm text-(--ui-text-tertiary)">
            {t.skills.hub.timedOut(hubSearch.data.timed_out.join(', '))}
          </p>
        ) : null}
        {nothing && community.length === 0 && !(searching && wantsSkills && view !== 'yours') ? (
          <PanelEmpty
            action={
              <Button onClick={() => (view === 'browse' ? onQueryChange('') : onView('browse'))} size="sm" variant="secondary">
                {view === 'browse' ? copy.clearSearch : copy.searchEverything}
              </Button>
            }
            description={copy.noMatchBody}
            icon="search"
            title={copy.noMatch(text)}
          />
        ) : null}
      </>
    )
  }

  const everything = () => {
    // Connectors you use lead: they are few and personal. Then the skills you run most.
    const ready = mine.filter(item => item.enabled && item.kind !== 'plugin')

    const picks = [
      ...ready.filter(item => item.kind === 'connector').slice(0, READY_PICKS / 2),
      ...ready.filter(item => item.kind === 'skill')
    ].slice(0, READY_PICKS)

    return (
      <>
        {section('ready', copy.ready, picks, showAll(mine.length, 'yours'))}
        {JOBS.map(job => {
          const items = shown.filter(item => item.job === job)
          const fresh = items.filter(item => !item.added)
          const top = [...fresh, ...items.filter(item => item.added)].slice(0, PICKS_PER_JOB)

          return section(job, copy.jobs[job], top, items.length > top.length ? showAll(items.length, job) : null)
        })}
        {section('other', copy.other, shown.filter(item => !item.job && (kind === 'plugin' || item.kind !== 'plugin' || !item.added)))}
        {communitySection}
      </>
    )
  }

  const content = text
    ? searchResults()
    : pool.length === 0 && (view === 'yours' || (view === 'browse' && kind === 'plugin'))
      ? <PanelEmpty icon="extensions" title={copy.nothingYet} />
      : view === 'browse'
        ? everything()
        : view === 'yours'
          ? KINDS.map(each => section(each, copy.kinds[each], mine.filter(item => item.kind === each)))
        : (section(view, copy.jobs[view], pool) ?? <PanelEmpty icon="search" title={copy.emptyJob(copy.jobs[view])} />)

  const installedHub = settled?.skill
    ? Object.entries(hub.data?.installed ?? {}).find(
        ([identifier, entry]) => (entry.name || identifier.split('/').pop()) === settled.name
      )
    : undefined

  const panelActions = (item: CatalogItem): ReactNode => (
    <>
      {!item.added ? (
        <Button loading={isBusy(item)} onClick={() => add(item)} size="sm">
          {item.card?.verb === 'connect' || item.card?.ways.local?.authType === 'oauth' ? copy.addAndSignIn : copy.addPlain}
        </Button>
      ) : item.card && connectorVerb(item) ? (
        verbButton(item.card, 'sm')
      ) : item.enabled && start && item.kind !== 'plugin' ? (
        <Button onClick={() => start(startText(item))} size="sm">
          {copy.tryIt}
        </Button>
      ) : null}
      {item.card ? (
        <Button onClick={() => connectors.open(item.card!)} size="sm" variant="secondary">
          {copy.details}
        </Button>
      ) : item.added ? (
        <Button onClick={() => onManage(item)} size="sm" variant="secondary">
          {copy.manage}
        </Button>
      ) : null}
      {item.added ? toggle(item) : null}
    </>
  )

  // GitHub is a sign-in on this computer, not a catalogue item, so it is placed by hand.
  const showGithub =
    (kind === 'all' || kind === 'connector') && (text ? /\bgit/i.test(text) : kind === 'connector' || view === 'code')

  const loading = !skills && !skillsError && catalog.length === 0

  return (
    <div className="relative flex h-full min-h-0 min-w-0">
      <div
        className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-6 overflow-y-auto overscroll-contain px-3 pb-8 @container"
        ref={listRef}
      >
        {skillsError || official.isError || connectors.hosted.phase === 'failed' ? (
          <ErrorBanner className="mx-2 items-center">
            <span className="flex flex-wrap items-center gap-2">
              {copy.partlyFailed}
              <Button
                onClick={() => {
                  onRefresh()
                  connectors.hosted.refetch()
                }}
                size="xs"
                variant="text"
              >
                {t.common.retry}
              </Button>
            </span>
          </ErrorBanner>
        ) : null}
        {showGithub ? <div className="mx-2"><GithubCard /></div> : null}
        {loading ? <PageLoader label={t.skills.loading} /> : content}
      </div>
      {settled ? (
        <ItemPanel
          actions={panelActions(settled)}
          hub={installedHub ? { entry: installedHub[1], identifier: installedHub[0] } : undefined}
          item={settled}
          key={settled.key}
          onChanged={() => {
            void hub.refetch()
            void official.refetch()
          }}
          onClose={() => setOpenKey(null)}
          onTry={start}
          profile={profile}
        />
      ) : null}
      {connectors.dialogs}
    </div>
  )
}
