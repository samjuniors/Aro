import { atom } from 'nanostores'

import { pluginRest } from '@/api/plugins'
import { renameSession } from '@/api/sessions'
import { setToolsetEnabled } from '@/api/toolsets'
import { $workspaceOpenTabs, openWorkspaceTab, WORKSPACE_OPEN_TABS_STORAGE_KEY } from '@/app/right-sidebar/store'
import { NEW_CHAT_ROUTE, sessionRoute } from '@/app/routes'
import { startTaskInFolder } from '@/aro/new-task-folder'
import { $pluginDecisions, pluginActive, setPluginEnabled } from '@/contrib/plugins-store'
import { readJson, readKey, writeJson, writeKey } from '@/lib/storage'
import { setFileBrowserOpen } from '@/store/layout'
import { $selectedStoredSessionId } from '@/store/session'

/** Autopilot runs on the Kanban plugin (board, dispatcher, worker per task). */
export const AUTOPILOT_PLUGIN = 'kanban'
const AUTOPILOT_TOOLSET = 'kanban'
const LEAD_KEY = 'aro.autopilot.leadSession'
const LEADS_KEY = 'aro.autopilot.leads'
const PROJECT_KEY = 'aro.autopilot.project'

/** An Autopilot project is a Kanban board: its own folder, threads and lead chat (like Claude Projects). */
export interface AutopilotProject {
  slug: string
  name?: null | string
  /** The project's Instructions; the lead chat gets them in its system prompt. */
  description?: null | string
  default_workdir?: null | string
  created_at?: number
  total?: number
}

export const $autopilotProject = atom<AutopilotProject | null>(readJson<AutopilotProject>(PROJECT_KEY))

const leads = (): Record<string, string> => readJson<Record<string, string>>(LEADS_KEY) ?? {}

/** Appends the open project's board to a kanban REST path; the default board needs none. */
export function boardPath(path: string): string {
  const slug = $autopilotProject.get()?.slug

  if (!slug || slug === 'default') {
    return path
  }

  return `${path}${path.includes('?') ? '&' : '?'}board=${encodeURIComponent(slug)}`
}

export const projectSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'project'

/** `base`, or `base-2`, `base-3`… when taken; never the default board's slug. */
export function freeSlug(base: string, taken: Iterable<string>): string {
  const used = new Set([...taken, 'default'])
  let slug = base

  for (let n = 2; used.has(slug); n += 1) {
    slug = `${base}-${n}`
  }

  return slug
}

/** Creates the project's board in its folder. The board POST hands back an existing board on a slug clash,
 *  so a name that maps to a taken slug ("My App" vs "my-app", any non-Latin name) gets a numbered one. */
export async function createAutopilotProject(name: string, folder: string, goal = ''): Promise<AutopilotProject> {
  const existing = await pluginRest<{ boards?: AutopilotProject[] }>(AUTOPILOT_PLUGIN, '/boards').catch(() => null)
  const slug = freeSlug(projectSlug(name), (existing?.boards ?? []).map(b => b.slug))

  const { board } = await pluginRest<{ board: AutopilotProject }>(AUTOPILOT_PLUGIN, '/boards', {
    method: 'POST',
    body: { slug, name, description: goal || undefined, default_workdir: folder || undefined }
  })

  return board
}

export const $autopilotEnabled = atom(pluginActive(AUTOPILOT_PLUGIN, false))
$pluginDecisions.subscribe(() => $autopilotEnabled.set(pluginActive(AUTOPILOT_PLUGIN, false)))

/** Turns on the kanban tools for the agent, then the desktop half, in the same
 *  order as Settings > Plugins so the two never disagree. */
export async function enableAutopilot(): Promise<void> {
  await setToolsetEnabled(AUTOPILOT_TOOLSET, true)
  await setPluginEnabled(AUTOPILOT_PLUGIN, true)
}

/** The thread open in the Threads pane, or null for the list. */
export const $openThreadId = atom<null | string>(null)
export const openThread = (id: string) => $openThreadId.set(id)
export const closeThread = () => $openThreadId.set(null)

export const leadSessionId = (): null | string => {
  const slug = $autopilotProject.get()?.slug ?? 'default'

  return leads()[slug] || (slug === 'default' ? readKey(LEAD_KEY) : null) || null
}

/** True when the session is any project's lead chat. */
export const isLeadSession = (id: null | string | undefined) =>
  Boolean(id) && (Object.values(leads()).includes(id as string) || readKey(LEAD_KEY) === id)

/** Leaving the draft lead for New task drops the Autopilot greeting. */
export const leaveAutopilotDraft = () => $autopilotDraft.set(false)

let stopWatchingNewLead: (() => void) | null = null

/** True while the new-chat screen is the not-yet-started Autopilot lead, so home can greet it as Autopilot. */
export const $autopilotDraft = atom(false)

/** True while the New project dialog is open (the sidebar's Autopilot "+" opens it). */
export const $autopilotCreating = atom(false)

/** Autopilot home: the projects list, full width, like Claude Projects. */
export function openAutopilot(navigate: (to: string) => void): void {
  stopWatchingNewLead?.()
  stopWatchingNewLead = null
  $autopilotProject.set(null)
  writeJson(PROJECT_KEY, null)
  $autopilotDraft.set(true)
  navigate(NEW_CHAT_ROUTE)
}

/** Opens a project's lead chat with its Threads pane beside it. The first
 *  time, it opens a new chat in the project folder and adopts the session the first message creates. */
export async function openAutopilotProject(navigate: (to: string) => void, project: AutopilotProject): Promise<void> {
  // shortcut: the lead's kanban tools fall back to the CURRENT board, so opening a project makes it current;
  // two projects' leads working at once would share whichever was opened last. Pass board explicitly if that matters.
  await pluginRest(AUTOPILOT_PLUGIN, `/boards/${encodeURIComponent(project.slug)}/switch`, { method: 'POST' }).catch(
    () => undefined
  )
  $autopilotProject.set(project)
  writeJson(PROJECT_KEY, project)

  setFileBrowserOpen(true)
  // Threads and Context go first in the tab strip so they are never scrolled out of view.
  const tabs = [...new Set(['threads' as const, 'context' as const, ...$workspaceOpenTabs.get()])]
  $workspaceOpenTabs.set(tabs)
  writeKey(WORKSPACE_OPEN_TABS_STORAGE_KEY, JSON.stringify(tabs))
  openWorkspaceTab('threads')

  const lead = leadSessionId()

  // shortcut: trusts the remembered id; if that chat was deleted the session view shows its own not-found state.
  if (lead) {
    $autopilotDraft.set(false)
    navigate(sessionRoute(lead))

    return
  }

  if (project.default_workdir) {
    await startTaskInFolder(project.default_workdir).catch(() => undefined)
  }

  navigate(NEW_CHAT_ROUTE)
  stopWatchingNewLead?.()
  $autopilotDraft.set(true)
  // shortcut: adopts the next session that gets selected; leaving for another chat first would adopt that one.
  stopWatchingNewLead = $selectedStoredSessionId.listen(id => {
    if (!id) {
      return
    }

    stopWatchingNewLead?.()
    stopWatchingNewLead = null
    $autopilotDraft.set(false)
    writeJson(LEADS_KEY, { ...leads(), [project.slug]: id })
    void renameSession(id, project.name || project.slug).catch(() => undefined)
  })
}

/** Saves the open project's Instructions (the board description). */
export async function saveProjectInstructions(text: string): Promise<void> {
  const project = $autopilotProject.get()

  if (!project) {
    return
  }

  const { board } = await pluginRest<{ board: AutopilotProject }>(
    AUTOPILOT_PLUGIN,
    `/boards/${encodeURIComponent(project.slug)}`,
    { method: 'PATCH', body: { description: text.trim() } }
  )

  const next = { ...project, description: board?.description ?? text.trim() }
  $autopilotProject.set(next)
  writeJson(PROJECT_KEY, next)
}
