import { atom } from 'nanostores'

import { sessionCreatedThisRun } from '@/app/session/hooks/use-session-actions/created-this-run'
import { persistBoolean, readJson, storedBoolean, writeJson } from '@/lib/storage'
import { modeBound } from '@/store/interface-mode'
import { currentSessionId } from '@/store/preview-ownership'
import { $selectedStoredSessionId } from '@/store/session'

const TAKEOVER_KEY = 'hermes.desktop.terminalTakeover'

// Simple mode rests the terminal closed without touching this preference; ⌃`
// still brings it up for the session.
const $terminalTakeoverPref = atom(storedBoolean(TAKEOVER_KEY, false))

$terminalTakeoverPref.subscribe(active => persistBoolean(TAKEOVER_KEY, active))

export const $terminalTakeover = modeBound('terminalOpen', $terminalTakeoverPref, active =>
  $terminalTakeoverPref.set(active)
)

export const setTerminalTakeover = (active: boolean) => $terminalTakeover.set(active)

/** A command queued to run in the embedded terminal. The terminal pane flushes
 *  (and clears) it once its session is live, so a value set before the pane
 *  mounts still runs. Cleared after flush so a later remount can't replay it. */
export const $terminalInjection = atom<null | string>(null)

/** Open the terminal pane and run a command in it. Used to disconnect external
 *  (CLI-managed) providers, which Hermes can't clear via the API — the user
 *  sees exactly what runs instead of Hermes silently deleting their creds. */
export const runInTerminal = (command: string) => {
  const trimmed = command.trim()

  if (!trimmed) {
    return
  }

  setTerminalTakeover(true)
  $terminalInjection.set(trimmed)
}

export type ContextSectionId =
  | 'overview'
  | 'files'
  | 'changes'
  | 'terminal'
  | 'search'
  | 'browser'
  | 'plan'
  | 'context'
  | 'sources'
  | 'git'
  | 'fleet'
  | 'threads'
  | 'launchpad'

export const CHAT_TABS_STORAGE_KEY = 'conductor.workspace.panel.byChat'

// 'browser' is left out: it opens as a docked page now, so a saved section tab is dropped on load.
const VALID_SECTIONS = new Set<ContextSectionId>([
  'overview',
  'files',
  'changes',
  'terminal',
  'search',
  'plan',
  'context',
  'sources',
  'git',
  'fleet',
  'threads',
  'launchpad'
])

/** One chat's side panel: its open tabs, the one on screen, and the tabs the task has already been offered. */
interface ChatTabs {
  offered: ContextSectionId[]
  section: ContextSectionId
  tabs: ContextSectionId[]
}

const MAX_CHATS = 60
/** The new-task screen, before its chat exists. Kept in memory only, so the app always starts it clean. */
const DRAFT = ''
const emptyTabs = (): ChatTabs => ({ offered: [], section: 'launchpad', tabs: [] })

const validSections = (value: unknown): ContextSectionId[] =>
  Array.isArray(value) ? value.filter(s => VALID_SECTIONS.has(s) && s !== 'launchpad') : []

function readSavedChats(): Map<string, ChatTabs> {
  const saved = readJson<Record<string, Partial<ChatTabs>>>(CHAT_TABS_STORAGE_KEY)

  return new Map(
    Object.entries(saved ?? {}).map(([id, value]) => {
      const tabs = validSections(value?.tabs)
      const section = value?.section && tabs.includes(value.section) ? value.section : 'launchpad'

      return [id, { offered: validSections(value?.offered), section, tabs }]
    })
  )
}

const chats = readSavedChats()
const chatKey = (id: null | string) => currentSessionId(id) ?? DRAFT
let chat = chatKey($selectedStoredSessionId.get())

const initial = chats.get(chat) ?? emptyTabs()
let offered = initial.offered

export const $rightSidebarSection = atom<ContextSectionId>(initial.section)
/** The panel fills the window. */
export const $workspaceFullscreen = atom(false)
/** Bumped to ask the mounted panel to re-read its folder and git state. */
export const $workspaceRefresh = atom(0)
export const $workspaceOpenTabs = atom<ContextSectionId[]>(initial.tabs)

function writeChat(id: string, value: ChatTabs) {
  // Re-insert so the oldest-used chat is the first to be dropped.
  chats.delete(id)
  chats.set(id, value)

  while (chats.size > MAX_CHATS) {
    chats.delete(chats.keys().next().value as string)
  }

  writeJson(CHAT_TABS_STORAGE_KEY, Object.fromEntries([...chats].filter(([key]) => key !== DRAFT)))
}

const saveChat = () =>
  writeChat(chat, { offered, section: $rightSidebarSection.get(), tabs: $workspaceOpenTabs.get() })

function showChat({ offered: nextOffered, section, tabs }: ChatTabs) {
  offered = nextOffered
  $workspaceOpenTabs.set(tabs)
  $rightSidebarSection.set(section)
}

$selectedStoredSessionId.listen(id => {
  const next = chatKey(id)

  if (next === chat) {
    return
  }

  const from = chat
  chat = next

  // Same chat under a new id: the draft just became a chat, or compaction gave the chat a new one.
  if ((from === DRAFT && sessionCreatedThisRun(next) && !chats.has(next)) || (from !== DRAFT && chatKey(from) === next)) {
    chats.delete(from)
    saveChat()

    return
  }

  showChat(chats.get(next) ?? emptyTabs())
})

export const openWorkspaceTab = (section: ContextSectionId) => setRightSidebarSection(section)

export const closeWorkspaceTab = (section: ContextSectionId) => {
  const next = $workspaceOpenTabs.get().filter(s => s !== section)
  $workspaceOpenTabs.set(next)

  if ($rightSidebarSection.get() === section) {
    $rightSidebarSection.set(next.at(-1) ?? 'launchpad')
  }

  saveChat()
}

export const setRightSidebarSection = (section: ContextSectionId) => {
  const current = $workspaceOpenTabs.get()

  if (section !== 'launchpad' && !current.includes(section)) {
    $workspaceOpenTabs.set([...current, section])
  }

  $rightSidebarSection.set(section)
  saveChat()
}

export const workspaceTabOffered = (section: ContextSectionId) => offered.includes(section)

/** Add a tab because the task now has something to show in it. Once per chat, so closing it keeps it closed;
 *  it comes to the front only when no other tab is open. */
export const offerWorkspaceTab = (section: ContextSectionId) => {
  if (offered.includes(section)) {
    return
  }

  offered = [...offered, section]
  const current = $workspaceOpenTabs.get()

  if (!current.includes(section)) {
    $workspaceOpenTabs.set([...current, section])

    if (!current.length) {
      $rightSidebarSection.set(section)
    }
  }

  saveChat()
}

/** Put `tabs` first in a chat's strip (null = the new-task screen) and show the first, even before that chat is on screen. */
export const leadWithWorkspaceTabs = (id: null | string, tabs: ContextSectionId[]) => {
  const key = chatKey(id)

  if (key === chat) {
    saveChat()
  }

  const saved = chats.get(key) ?? emptyTabs()
  const next = { ...saved, section: tabs[0] ?? saved.section, tabs: [...new Set([...tabs, ...saved.tabs])] }
  writeChat(key, next)

  if (key === chat) {
    showChat(next)
  }
}
