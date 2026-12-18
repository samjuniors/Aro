import { NO_PROJECT_ID } from '@/app/chat/sidebar/projects/workspace-groups'
import { setAroDraftProject } from '@/aro/project-session-map'
import { $projectScope } from '@/store/project-scope'
import {
  createProject,
  enterProject,
  followEnteredProjectCwd,
  pickProjectFolder,
  projectIdForCwd,
  refreshProjectTree,
  resolveNewSessionCwd
} from '@/store/projects'
import {
  $configuredDefaultProjectDir,
  $currentCwd,
  $newChatWorkspaceTarget,
  setCurrentCwd,
  setNewChatWorkspaceTarget
} from '@/store/session'

/** The folder the next new task would run in ('' = none: the backend would pick one). Mirrors createBackendSessionForSend. */
export function newTaskFolder(): string {
  const target = $newChatWorkspaceTarget.get()

  if (typeof target === 'string') {
    return target.trim()
  }

  if (target === null || $projectScope.get() === NO_PROJECT_ID) {
    return ''
  }

  return $currentCwd.get().trim() || resolveNewSessionCwd()
}

/**
 * A task must run in a real project folder. When none is chosen, ask for one, make it
 * (or find) its project and point the new task at it. False when the user cancels.
 */
export async function ensureNewTaskFolder(): Promise<boolean> {
  if (newTaskFolder()) {
    return true
  }

  // A default workspace set in Settings counts as the user's choice.
  const dir = $configuredDefaultProjectDir.get().trim() || (await pickProjectFolder())?.trim()

  if (!dir) {
    return false
  }

  await startTaskInFolder(dir)

  return true
}

/** Point the next new task at `dir`: find (or make) its project and enter it. */
export async function startTaskInFolder(dir: string): Promise<void> {
  await refreshProjectTree().catch(() => undefined)
  let projectId = projectIdForCwd(dir)

  if (!projectId) {
    const name = dir.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || dir
    const created = await createProject({ name, folders: [dir], primaryPath: dir, use: true }).catch(() => null)
    projectId = created?.id ?? null
  }

  if (projectId) {
    enterProject(projectId)
    setAroDraftProject(projectId)
  }

  setCurrentCwd(dir)
  setNewChatWorkspaceTarget(dir)
  followEnteredProjectCwd(dir)
}
