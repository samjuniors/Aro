import { useStore } from '@nanostores/react'
import { useMemo, useState } from 'react'
import { useInRouterContext, useNavigate } from 'react-router'

import { useLocalDeviceSwitch } from '@/app/chat/sidebar/local-device-switch'
import { SETTINGS_ROUTE } from '@/app/routes'
import { IconBranch, IconCheck, IconCloud, IconFolder, IconFolderOpen, IconLaptop, IconPlus, IconTerminal } from '@/aro/Icons'
import { newTaskFolder, startTaskInFolder } from '@/aro/new-task-folder'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSearch,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { sortConnectionsForDisplay } from '@/lib/connection-display'
import { $activeConnectionId, $connectionsRegistry, selectConnection } from '@/store/connections'
import { notifyError } from '@/store/notifications'
import { $projectScope } from '@/store/project-scope'
import { $activeProjectId, $projects, $projectTree, openProjectCreate, pickProjectFolder } from '@/store/projects'
import {
  $configuredDefaultProjectDir,
  $currentCwd,
  $newChatWorkspaceTarget,
  $sessions
} from '@/store/session'

interface Place {
  git: boolean
  label: string
  last: number
  path: string
}

const RECENT = 5
const leaf = (path: string) => path.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || path
const samePath = (a: string, b: string) => a.replace(/[/\\]+$/, '').toLowerCase() === b.replace(/[/\\]+$/, '').toLowerCase()

/** Every folder OLYQA knows: projects you made and Git repos it found, newest first. */
function usePlaces(): Place[] {
  const tree = useStore($projectTree)
  const projects = useStore($projects)

  return useMemo(() => {
    const out: Place[] = []

    const add = (place: Place) => {
      if (place.path && !out.some(p => samePath(p.path, place.path))) {
        out.push(place)
      }
    }

    for (const node of tree) {
      if (!node.archived && !node.isNoProject && node.path) {
        add({ git: Boolean(node.isAuto || node.repos.length), label: node.label, last: node.lastActive ?? 0, path: node.path })
      }
    }

    for (const p of projects) {
      const path = p.primary_path || p.folders?.[0]?.path || ''

      if (!p.archived && path) {
        add({ git: false, label: p.name || leaf(path), last: 0, path })
      }
    }

    return out.sort((a, b) => b.last - a.last)
  }, [tree, projects])
}

/** The folder the next task runs in, kept live (newTaskFolder reads these atoms). */
function useDraftFolder(): string {
  useStore($newChatWorkspaceTarget)
  useStore($currentCwd)
  useStore($projectScope)
  useStore($projectTree)
  useStore($projects)
  useStore($activeProjectId)
  const fallback = useStore($configuredDefaultProjectDir)

  return newTaskFolder() || fallback.trim()
}

/** Claude-style "where" chip under the composer: the task's folder, and a menu to pick another. */
export function AroProjectPicker({ disabled, sessionId }: { disabled: boolean; sessionId?: null | string }) {
  const { t } = useI18n()
  const places = usePlaces()
  const draftFolder = useDraftFolder()
  const sessions = useStore($sessions)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const live = Boolean(sessionId && !sessionId.startsWith('draft_'))
  const folder = live ? sessions.find(s => s.id === sessionId)?.cwd?.trim() || '' : draftFolder
  const current = folder ? places.find(p => samePath(p.path, folder)) : undefined
  const label = current?.label || (folder ? leaf(folder) : t.aroComposer.whereChoose)
  const Glyph = current?.git ? IconBranch : IconFolder

  const chip = (
    <span className="aro-where-label" title={folder || undefined}>
      <Glyph size={15} />
      <span className="max-w-[14rem] truncate">{label}</span>
    </span>
  )

  // A running task stays in its folder; the chip just says where.
  if (live) {
    return (
      <span className="aro-where-chip" data-aro-project-control="" data-aro-project-selected={folder ? '' : undefined}>
        {chip}
      </span>
    )
  }

  const choose = (path: string) => {
    setOpen(false)
    void startTaskInFolder(path).catch(error => notifyError(error, t.aroComposer.whereChoose))
  }

  const row = (place: Place) => (
    <DropdownMenuItem className="aro-where-row" key={place.path} onSelect={() => choose(place.path)} title={place.path}>
      {place.git ? <IconBranch size={15} /> : <IconFolder size={15} />}
      <span className="min-w-0 flex-1 truncate">{place.label}</span>
      {folder && samePath(place.path, folder) ? <IconCheck className="aro-where-check" size={14} /> : null}
    </DropdownMenuItem>
  )

  const q = query.trim().toLowerCase()
  const found = q ? places.filter(p => p.label.toLowerCase().includes(q) || p.path.toLowerCase().includes(q)) : []
  const folders = places.filter(p => !p.git)
  const repos = places.filter(p => p.git)
  const none = <DropdownMenuItem className="aro-where-row" disabled>{t.aroComposer.whereNone}</DropdownMenuItem>

  return (
    <DropdownMenu
      onOpenChange={next => {
        setOpen(next)
        setQuery('')
      }}
      open={open}
    >
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`${t.aroComposer.whereChoose}: ${label}`}
          className="aro-where-chip"
          data-aro-project-control=""
          data-aro-project-selected={folder ? '' : undefined}
          disabled={disabled}
          type="button"
        >
          {chip}
          <svg aria-hidden="true" className="aro-model-caret" height="12" viewBox="0 0 12 12" width="12">
            <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4" />
          </svg>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="aro-where-menu" side="bottom" sideOffset={6}>
        <DropdownMenuSearch onValueChange={setQuery} placeholder={t.aroComposer.whereSearch} value={query} />
        {q ? (
          found.length ? found.map(row) : none
        ) : (
          <>
            <DropdownMenuLabel className="aro-where-head">{t.aroComposer.whereRecent}</DropdownMenuLabel>
            {places.length ? places.slice(0, RECENT).map(row) : none}
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="aro-where-row">
                <IconFolder size={15} />
                <span className="flex-1">{t.aroComposer.whereFolders}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="aro-where-menu">{folders.length ? folders.map(row) : none}</DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="aro-where-row">
                <IconBranch size={15} />
                <span className="flex-1">{t.aroComposer.whereRepos}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="aro-where-menu">
                {repos.map(row)}
                {repos.length ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem className="aro-where-row" onSelect={() => openProjectCreate()}>
                  <IconPlus size={15} />
                  <span>{t.aroComposer.whereClone}</span>
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
              className="aro-where-row"
              onSelect={() =>
                void pickProjectFolder().then(dir => {
                  if (dir?.trim()) {
                    choose(dir.trim())
                  }
                })
              }
            >
              <IconFolderOpen size={15} />
              <span>{t.aroComposer.whereOpen}</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const KIND_ICON = { cloud: IconCloud, local: IconLaptop, remote: IconCloud, ssh: IconTerminal } as const

/** "Runs on": this computer, or a saved remote / SSH / cloud OLYQA. */
export function AroRunsOn({ disabled }: { disabled: boolean }) {
  return useInRouterContext() ? <RunsOnMenu disabled={disabled} /> : null
}

function RunsOnMenu({ disabled }: { disabled: boolean }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const registry = useStore($connectionsRegistry)
  const activeId = useStore($activeConnectionId)
  const { dialog, request } = useLocalDeviceSwitch()
  const connections = useMemo(() => sortConnectionsForDisplay(registry?.connections ?? []), [registry?.connections])
  const active = connections.find(c => c.id === activeId)
  const kind = active?.kind ?? 'local'
  const Glyph = KIND_ICON[kind] ?? IconLaptop
  const kindLabel = kind === 'local' ? t.settings.connections.kindLocal : active?.label || t.settings.connections.kindRemote
  const manage = () => navigate(`${SETTINGS_ROUTE}?tab=gateway`)

  const choose = async (id: string) => {
    const connection = connections.find(c => c.id === id)

    if (id === activeId) {
      return
    }

    if (connection?.kind === 'local' && !(await request({ connectionId: id, label: connection.label, replaceCenter: true }))) {
      return
    }

    await selectConnection(id).catch(error => notifyError(error, t.profiles.switchConnectionFailed(connection?.label ?? id)))
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label={`${t.aroComposer.runsOn}: ${kindLabel}`} className="aro-where-chip" data-aro-runs-on="" disabled={disabled} type="button">
            <span className="aro-where-label">
              <Glyph size={15} />
              <span className="max-w-[10rem] truncate">{kindLabel}</span>
            </span>
            <svg aria-hidden="true" className="aro-model-caret" height="12" viewBox="0 0 12 12" width="12">
              <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4" />
            </svg>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="aro-where-menu" side="bottom" sideOffset={6}>
          <DropdownMenuLabel className="aro-where-head">{t.aroComposer.runsOn}</DropdownMenuLabel>
          {(connections.length ? connections : [{ id: '', kind: 'local' as const, label: t.settings.connections.kindLocal }]).map(c => {
            const Icon = KIND_ICON[c.kind] ?? IconLaptop

            return (
              <DropdownMenuItem className="aro-where-row" key={c.id || 'local'} onSelect={() => c.id && void choose(c.id)}>
                <Icon size={15} />
                <span className="min-w-0 flex-1 truncate">{c.kind === 'local' ? t.settings.connections.kindLocal : c.label}</span>
                {(c.id ? c.id === activeId : !activeId) ? <IconCheck className="aro-where-check" size={14} /> : null}
              </DropdownMenuItem>
            )
          })}
          <DropdownMenuItem className="aro-where-row" onSelect={manage}>
            <IconPlus size={15} />
            <span>{t.aroComposer.runsAddSsh}</span>
          </DropdownMenuItem>
          <DropdownMenuItem className="aro-where-row" onSelect={manage}>
            <IconTerminal size={15} />
            <span>{t.aroComposer.runsOther}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog}
    </>
  )
}
