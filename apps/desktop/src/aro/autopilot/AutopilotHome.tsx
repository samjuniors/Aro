import { useStore } from '@nanostores/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type DragEvent, type FormEvent, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { pluginRest } from '@/api/plugins'
import { requestComposerInsert } from '@/app/chat/composer/focus'
import { IconFolder, IconLayers, IconPlus, IconSearch, IconX } from '@/aro/Icons'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useI18n } from '@/i18n'
import { relativeTime } from '@/lib/time'
import { notifyError } from '@/store/notifications'
import { pickProjectFolder } from '@/store/projects'

import {
  $autopilotCreating,
  $autopilotEnabled,
  AUTOPILOT_PLUGIN,
  type AutopilotProject,
  createAutopilotProject,
  openAutopilotProject
} from './autopilot'
import { ThreadsSetup } from './ThreadsSection'

const leaf = (path?: null | string) =>
  path
    ? path
        .replace(/[/\\]+$/, '')
        .split(/[/\\]/)
        .pop() || path
    : ''

/** Autopilot home, like Claude Projects: a card per project (a Kanban board with
 *  its own folder, lead chat and threads), search, sort and New project. */
export function AutopilotHome() {
  const enabled = useStore($autopilotEnabled)

  return (
    <div className="aro-ap-home pointer-events-auto" data-aro-autopilot-home="">
      {enabled ? <ProjectList /> : <ThreadsSetup />}
    </div>
  )
}

function ProjectList() {
  const { t } = useI18n()
  const a = t.aroAutopilot
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const creating = useStore($autopilotCreating)
  const setCreating = (open: boolean) => $autopilotCreating.set(open)
  const [query, setQuery] = useState<null | string>(null)
  const [byName, setByName] = useState(false)

  const { data, error, isPending } = useQuery({
    queryKey: ['autopilot', 'boards'],
    queryFn: () => pluginRest<{ boards: AutopilotProject[] }>(AUTOPILOT_PLUGIN, '/boards')
  })

  const projects = useMemo(() => {
    const needle = query?.trim().toLowerCase() ?? ''

    const list = (data?.boards ?? []).filter(
      p => !needle || `${p.name ?? ''} ${p.slug} ${p.default_workdir ?? ''}`.toLowerCase().includes(needle)
    )

    return list.sort((x, y) =>
      byName ? (x.name || x.slug).localeCompare(y.name || y.slug) : (y.created_at ?? 0) - (x.created_at ?? 0)
    )
  }, [byName, data, query])

  const open = (project: AutopilotProject, goal?: string) =>
    void openAutopilotProject(navigate, project)
      .then(() => goal && window.setTimeout(() => requestComposerInsert(goal), 400))
      .catch(err => notifyError(err, a.projects.openFailed))

  return (
    <>
      <header className="aro-ap-head">
        <h1 className="aro-ap-title">{a.projects.title}</h1>
        <div className="aro-ap-tools">
          {query !== null ? (
            <input
              aria-label={a.projects.search}
              autoFocus
              className="aro-ap-search"
              onBlur={() => !query && setQuery(null)}
              onChange={event => setQuery(event.target.value)}
              placeholder={a.projects.search}
              value={query}
            />
          ) : (
            <button aria-label={a.projects.search} className="aro-ap-icon" onClick={() => setQuery('')} type="button">
              <IconSearch size={16} />
            </button>
          )}
          <button
            aria-label={byName ? a.projects.sortRecent : a.projects.sortName}
            aria-pressed={byName}
            className="aro-ap-icon"
            onClick={() => setByName(v => !v)}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="16"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.6"
              viewBox="0 0 16 16"
              width="16"
            >
              <path d="M5 2.5v11M2.5 5 5 2.5 7.5 5M11 13.5v-11M8.5 11l2.5 2.5 2.5-2.5" />
            </svg>
          </button>
          <button className="aro-ap-new" data-aro-ap-new="" onClick={() => setCreating(true)} type="button">
            {a.projects.newProject}
          </button>
        </div>
      </header>

      <p className="aro-ap-section">{a.projects.all}</p>

      {error ? <p className="aro-ap-empty">{a.loadFailed}</p> : null}
      {!error && !isPending && !projects.length ? (
        <div className="aro-ap-empty">
          <IconLayers size={20} />
          <p>{a.projects.empty}</p>
        </div>
      ) : null}

      <ul className="aro-ap-grid">
        {projects.map(project => (
          <li key={project.slug}>
            <button
              className="aro-ap-card"
              data-aro-ap-project={project.slug}
              onClick={() => open(project)}
              type="button"
            >
              <span aria-hidden="true" className="aro-ap-card-icon">
                <IconFolder size={16} />
              </span>
              <span className="min-w-0">
                <span className="aro-ap-card-name">{project.name || project.slug}</span>
                <span className="aro-ap-card-meta">
                  {[
                    project.created_at ? relativeTime(project.created_at * 1000) : null,
                    leaf(project.default_workdir),
                    a.projects.threads(project.total ?? 0)
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <NewProjectDialog
        onCreated={(project, goal) => {
          setCreating(false)
          void queryClient.invalidateQueries({ queryKey: ['autopilot', 'boards'] })
          open(project, goal)
        }}
        onOpenChange={setCreating}
        open={creating}
      />
    </>
  )
}

function NewProjectDialog({
  open,
  onOpenChange,
  onCreated
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (project: AutopilotProject, goal: string) => void
}) {
  const { t } = useI18n()
  const a = t.aroAutopilot.projects
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [context, setContext] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const add = (paths: string[]) => setContext(current => [...new Set([...current, ...paths.filter(Boolean)])])

  const drop = (event: DragEvent) => {
    event.preventDefault()
    const getPath = window.hermesDesktop?.getPathForFile
    add(Array.from(event.dataTransfer.files).map(file => (getPath ? getPath(file) : '')))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()

    if (!name.trim()) {
      return
    }

    setBusy(true)

    try {
      // shortcut: the first context entry is taken as the project folder (files are rejected by the board API and
      // only passed to the lead as context); a real folder-vs-file check needs a stat call.
      const [folder, ...rest] = context
      const project = await createAutopilotProject(name.trim(), folder ?? '', goal.trim())

      const brief = [goal.trim(), rest.length ? `${a.contextLead}\n${rest.map(p => `- ${p}`).join('\n')}` : '']
        .filter(Boolean)
        .join('\n\n')

      setName('')
      setGoal('')
      setContext([])
      onCreated(project, brief)
    } catch (err) {
      notifyError(err, a.createFailed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="aro-ap-dialog max-w-[32rem]">
        <DialogTitle className="aro-ap-dialog-title">{a.newProject}</DialogTitle>
        <form className="aro-ap-form" data-aro-ap-form="" onSubmit={event => void submit(event)}>
          <label className="aro-ap-label">
            {a.name}
            <span className="aro-ap-input-wrap">
              <IconLayers className="text-aro-ink-3" size={16} />
              <input
                autoFocus
                className="aro-ap-input"
                onChange={event => setName(event.target.value)}
                placeholder={a.namePlaceholder}
                value={name}
              />
            </span>
          </label>
          <label className="aro-ap-label">
            <span>
              {a.goal} <span className="aro-ap-optional">{a.optional}</span>
            </span>
            <textarea
              className="aro-ap-textarea"
              onChange={event => setGoal(event.target.value)}
              placeholder={a.goalPlaceholder}
              rows={3}
              value={goal}
            />
          </label>
          <div className="aro-ap-context">
            <div className="aro-ap-context-head">
              <span>
                {a.context} <span className="aro-ap-optional">{a.optional}</span>
              </span>
              <button
                aria-label={a.addContext}
                className="aro-ap-icon"
                onClick={() => void pickProjectFolder().then(dir => dir?.trim() && add([dir.trim()]))}
                type="button"
              >
                <IconPlus size={16} />
              </button>
            </div>
            <div className="aro-ap-drop" onDragOver={event => event.preventDefault()} onDrop={drop}>
              {context.length ? (
                <ul className="aro-ap-context-list">
                  {context.map((path, index) => (
                    <li key={path}>
                      <IconFolder size={14} />
                      <span className="min-w-0 flex-1 truncate">{path}</span>
                      {index === 0 ? <span className="aro-ap-optional">{a.workFolder}</span> : null}
                      <button
                        aria-label={a.remove}
                        className="aro-ap-icon"
                        onClick={() => setContext(current => current.filter(p => p !== path))}
                        type="button"
                      >
                        <IconX size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <span>{a.dropHint}</span>
              )}
            </div>
          </div>
          <div className="aro-ap-actions">
            <button className="aro-ap-cancel" onClick={() => onOpenChange(false)} type="button">
              {a.cancel}
            </button>
            <button className="aro-ap-new" disabled={busy || !name.trim()} type="submit">
              {busy ? a.creating : a.create}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
