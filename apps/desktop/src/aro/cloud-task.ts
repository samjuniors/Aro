import { atom } from 'nanostores'

import { browserSignIn, GITHUB_TOAST_ID } from '@/aro/github-connect'
import { startTaskInFolder } from '@/aro/new-task-folder'
import { translateNow } from '@/i18n'
import { $activeConnectionId, refreshConnectionsRegistry, selectConnection } from '@/store/connections'
import { dismissNotification, notify, notifyError } from '@/store/notifications'

/** The repository whose codespace is being readied; '' when none is. */
export const $openingCloud = atom('')

/** Start the next task in a repository's codespace on GitHub. The first time creates it and installs OLYQA there. */
export async function startCloudTask(repo: string): Promise<void> {
  const open = window.hermesDesktop?.openCodespace

  if (!open || $openingCloud.get()) {
    return
  }

  $openingCloud.set(repo)

  const ready = () => {
    notify({ durationMs: 0, id: GITHUB_TOAST_ID, message: translateNow('aroGithub.cloudStarting'), title: repo })

    return open(repo)
  }

  try {
    const task = await ready().catch(async error => {
      if (!String(error).includes('needs-codespace-scope')) {
        throw error
      }

      await browserSignIn(true)

      return ready()
    })

    await refreshConnectionsRegistry()
    await selectConnection(task.connectionId)

    // The user picked another machine while this one was starting.
    if ($activeConnectionId.get() === task.connectionId) {
      await startTaskInFolder(task.repoPath, task.path)
    }

    dismissNotification(GITHUB_TOAST_ID)
  } catch (error) {
    dismissNotification(GITHUB_TOAST_ID)
    notifyError(error, translateNow('aroComposer.whereOpenFailed', repo))
  } finally {
    $openingCloud.set('')
  }
}
