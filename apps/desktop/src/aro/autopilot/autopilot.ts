import { atom } from 'nanostores'

import { renameSession } from '@/api/sessions'
import { setToolsetEnabled } from '@/api/toolsets'
import { $workspaceOpenTabs, openWorkspaceTab, WORKSPACE_OPEN_TABS_STORAGE_KEY } from '@/app/right-sidebar/store'
import { NEW_CHAT_ROUTE, sessionRoute } from '@/app/routes'
import { $pluginDecisions, pluginActive, setPluginEnabled } from '@/contrib/plugins-store'
import { readKey, writeKey } from '@/lib/storage'
import { setFileBrowserOpen } from '@/store/layout'
import { $selectedStoredSessionId } from '@/store/session'

/** Autopilot runs on the Kanban plugin (board, dispatcher, worker per task). */
export const AUTOPILOT_PLUGIN = 'kanban'
const AUTOPILOT_TOOLSET = 'kanban'
const LEAD_KEY = 'aro.autopilot.leadSession'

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

export const leadSessionId = (): null | string => readKey(LEAD_KEY) || null

/** Leaving the draft lead for New task drops the Autopilot greeting. */
export const leaveAutopilotDraft = () => $autopilotDraft.set(false)

let stopWatchingNewLead: (() => void) | null = null

/** True while the new-chat screen is the not-yet-started Autopilot lead, so home can greet it as Autopilot. */
export const $autopilotDraft = atom(false)

/** Opens the lead chat with the Threads pane beside it. The first time, it
 *  opens a new chat and adopts the session the first message creates. */
export function openAutopilot(navigate: (to: string) => void, leadTitle: string): void {
  setFileBrowserOpen(true)
  // Threads goes first in the tab strip so it is never scrolled out of view.
  const tabs = ['threads' as const, ...$workspaceOpenTabs.get().filter(tab => tab !== 'threads')]
  $workspaceOpenTabs.set(tabs)
  writeKey(WORKSPACE_OPEN_TABS_STORAGE_KEY, JSON.stringify(tabs))
  openWorkspaceTab('threads')

  const lead = leadSessionId()

  // shortcut: trusts the remembered id; if that chat was deleted the session view shows its own not-found state.
  if (lead) {
    navigate(sessionRoute(lead))

    return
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
    writeKey(LEAD_KEY, id)
    void renameSession(id, leadTitle).catch(() => undefined)
  })
}
