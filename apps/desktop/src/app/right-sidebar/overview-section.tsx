import { useStore } from '@nanostores/react'
import { useEffect, useMemo, useState } from 'react'

import {
  IconChevronRight,
  IconFile,
  IconFilePlus,
  IconLayers,
  IconRefresh,
  IconTerminal,
  IconUndo
} from '@/aro/Icons'
import { messagesToSteps, useAroCheckpoints } from '@/aro/live'
import { ToastHost, useToasts } from '@/aro/toasts'
import { Bar, Button } from '@/aro/ui'
import { Codicon } from '@/components/ui/codicon'
import { useI18n } from '@/i18n'
import { sessionTitle as titleOf } from '@/lib/chat-runtime'
import { displayPath } from '@/lib/display-path'
import { formatCombo } from '@/lib/keybinds/combo'
import { cn } from '@/lib/utils'
import { repoStatusForCwd } from '@/store/coding-status'
import { confirm } from '@/store/confirm'
import { activeGateway } from '@/store/gateway'
import { notifyError } from '@/store/notifications'
import { $reviewFiles, $reviewScopeCwd, refreshReview, reviewRepoCwd, selectReviewFile } from '@/store/review'
import { $activeSessionId, $messages, $selectedStoredSessionId, $sessions, sessionMatchesStoredId } from '@/store/session'
import { $focusedWorkspaceCwd } from '@/store/session-states'
import { $subagentsBySession } from '@/store/subagents'
import { $todosBySession } from '@/store/todos'

import { openWorkspaceTab } from './store'

function getFileBadge(path: string) {
  const ext = path.split('.').pop()?.toLowerCase()

  if (ext === 'tsx' || ext === 'ts') {
    return <span className="rounded-control bg-aro-sky-tint border border-aro-sky/30 px-1 py-0.5 text-aro-xs font-semibold text-aro-sky-fg shrink-0">TS</span> // i18n-allow: file-type tag
  }

  if (ext === 'jsx' || ext === 'js') {
    return <span className="rounded-control bg-aro-amber-tint border border-aro-amber/30 px-1 py-0.5 text-aro-xs font-semibold text-aro-amber-fg shrink-0">JS</span> // i18n-allow: file-type tag
  }

  if (ext === 'md') {
    return <span className="rounded-control bg-aro-mint-tint border border-aro-mint/30 px-1 py-0.5 text-aro-xs font-semibold text-aro-mint-fg shrink-0">MD</span> // i18n-allow: file-type tag
  }

  if (ext === 'css' || ext === 'scss') {
    return <span className="rounded-control bg-aro-cyan-tint border border-aro-cyan/30 px-1 py-0.5 text-aro-xs font-semibold text-aro-cyan-fg shrink-0">CSS</span> // i18n-allow: file-type tag
  }

  if (ext === 'json' || ext === 'yaml' || ext === 'yml') {
    return <Codicon className="text-aro-amber shrink-0" name="json" size="0.8rem" />
  }

  if (['py', 'rs', 'go', 'cpp', 'c', 'java'].includes(ext || '')) {
    return <Codicon className="text-aro-ink-3 shrink-0" name="file-code" size="0.8rem" />
  }

  return <IconFile className="text-aro-ink-4 shrink-0" size={13} />
}

export function OverviewSection() {
  const { t } = useI18n()
  const { items, toast } = useToasts()

  const activeSessionId = useStore($activeSessionId)
  const selectedStoredId = useStore($selectedStoredSessionId)
  const sessionId = activeSessionId || selectedStoredId
  const sessions = useStore($sessions)
  const messages = useStore($messages)
  const targetCwd = useStore($focusedWorkspaceCwd)
  const files = useStore($reviewFiles)

  // The file list is only read while a tab that shows it is open, so ask for it here too.
  useEffect(() => {
    $reviewScopeCwd.set(targetCwd || null)
    void refreshReview()
  }, [targetCwd])

  const cwd = reviewRepoCwd() || targetCwd || ''
  const repoStatus = useStore(repoStatusForCwd(cwd))
  const currentBranch = repoStatus?.branch

  const liveCheckpoints = useAroCheckpoints(sessionId, Boolean(sessionId))
  const checkpoints = liveCheckpoints ?? []

  const sessionObj = useMemo(() => {
    return selectedStoredId ? sessions.find(s => sessionMatchesStoredId(s, selectedStoredId)) : undefined
  }, [sessions, selectedStoredId])

  const sessionTitle = sessionObj ? titleOf(sessionObj) : t.aroOverview.turnOverview
  const steps = useMemo(() => messagesToSteps(messages), [messages])

  // Count metrics
  const totalAdded = useMemo(() => files.reduce((acc, f) => acc + (f.added || 0), 0), [files])
  const totalRemoved = useMemo(() => files.reduce((acc, f) => acc + (f.removed || 0), 0), [files])

  const toolSteps = useMemo(() => {
    return steps.filter(s => s.type === 'tool')
  }, [steps])

  const todosMap = useStore($todosBySession)
  const todos = useMemo(() => (sessionId ? todosMap[sessionId] ?? [] : []), [sessionId, todosMap])
  const completedTodos = useMemo(() => todos.filter(t => t.status === 'completed').length, [todos])

  const subagentsMap = useStore($subagentsBySession)
  const sessionSubagents = useMemo(() => (sessionId ? subagentsMap[sessionId] ?? [] : []), [sessionId, subagentsMap])

  const [restoringHash, setRestoringHash] = useState<string | null>(null)

  const handleRestoreCheckpoint = async (hash: string) => {
    if (!sessionId) {
      toast('No active session for rollback', 'rose')

      return
    }

    const gateway = activeGateway()

    if (!gateway) {
      toast('Gateway not connected', 'rose')

      return
    }

    const ok = await confirm({
      confirmLabel: 'Restore',
      description:
        'Project files go back to this checkpoint, and the last message and its reply are removed from the chat.',
      destructive: true,
      title: `Restore checkpoint ${hash.slice(0, 7)}?`
    })

    if (!ok) {
      return
    }

    try {
      setRestoringHash(hash)

      const result = await gateway.request<{ error?: string; success?: boolean }>('rollback.restore', {
        session_id: sessionId,
        hash
      })

      // A refused restore still answers OK, with success: false.
      if (!result?.success) {
        throw new Error(result?.error || 'The checkpoint was not restored')
      }

      toast(`Restored checkpoint ${hash.slice(0, 7)} — working tree rolled back`, 'mint')
      void refreshReview()
    } catch (err) {
      notifyError(err, 'Checkpoint rollback failed')
      toast('Restore rejected by gateway', 'rose')
    } finally {
      setRestoringHash(null)
    }
  }

  const handleSelectFile = (file: typeof files[0]) => {
    void selectReviewFile(file)
    openWorkspaceTab('changes')
  }

  return (
    <div className="aro-scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto bg-aro-base p-3.5 space-y-5">
      <div>
        <h2 className="truncate text-aro-md font-semibold text-aro-ink">{sessionTitle}</h2>
        <p className="mt-1 text-aro-sm text-aro-ink-3 tabular-nums">
          {currentBranch ? `${currentBranch} · ` : ''}
          {files.length} files <span className="text-aro-mint">+{totalAdded}</span>{' '}
          <span className="text-aro-rose">−{totalRemoved}</span> · {toolSteps.length} steps
        </p>

        {/* Plan bar if todos exist */}
        {todos.length > 0 && (
          <div className="mt-3 border-t border-aro-line-soft/80 pt-2.5">
            <div className="flex items-center justify-between text-aro-xs text-aro-ink-4 mb-1.5">
              <span>{t.aroOverview.planProgress}</span>
              <span className="text-aro-ink-2 font-semibold">{completedTodos}/{todos.length} done</span>
            </div>
            <Bar height={4} tone="iris" value={Math.round((completedTodos / todos.length) * 100)} />
          </div>
        )}
      </div>

      {/* 2. Touched Files Ledger (Codex Review Interaction) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <IconFile className="text-aro-ink-3" size={13} />
            <span className="text-aro-sm font-medium text-aro-ink">
              Changed Files ({files.length})
            </span>
          </div>
          {files.length > 0 && (
            <button
              className="flex items-center gap-1 text-aro-xs text-aro-ink-3 hover:text-aro-ink transition-colors cursor-pointer"
              onClick={() => openWorkspaceTab('changes')}
              type="button"
            >
              <span>{t.aroOverview.reviewDiffs}</span>
              <span className="rounded-control border border-aro-line-soft bg-aro-raise px-1 text-aro-2xs text-aro-ink-3">{formatCombo('mod+shift+g')}</span>
              <IconChevronRight size={11} />
            </button>
          )}
        </div>

        {files.length === 0 ? (
          <div className="rounded-control border border-dashed border-aro-line-soft p-5 text-center bg-aro-sunken/30">
            <IconFilePlus className="mx-auto text-aro-ink-4 opacity-50 mb-1.5" size={24} />
            <p className="text-aro-sm text-aro-ink-3 font-medium">{t.aroOverview.treeClean}</p>
            <p className="text-aro-xs text-aro-ink-4 mt-0.5">{t.aroOverview.treeCleanHint}</p>
          </div>
        ) : (
          <div className="overflow-hidden">
            {files.map(f => {
              const fileName = f.path.split(/[\\/]+/).pop() || f.path

              const parentDir = f.path.includes('/') || f.path.includes('\\')
                ? f.path.slice(0, f.path.lastIndexOf(f.path.includes('/') ? '/' : '\\'))
                : ''

              return (
                <button
                  className="flex items-center justify-between w-full rounded-control px-2 py-1.5 text-left hover:bg-aro-hover/70 transition-colors cursor-pointer group select-none"
                  key={f.path}
                  onClick={() => handleSelectFile(f)}
                  type="button"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {getFileBadge(f.path)}
                    <div className="flex min-w-0 flex-1 items-baseline gap-2">
                      <p className="shrink-0 text-aro-sm font-medium text-aro-ink truncate">
                        {fileName}
                      </p>
                      {parentDir && (
                        <p className="text-aro-xs text-aro-ink-4 truncate" title={displayPath(f.path)}>
                          {parentDir}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-aro-xs pl-2">
                    <span className="text-aro-mint font-medium tabular-nums">+{f.added}</span>
                    <span className="text-aro-rose font-medium tabular-nums">−{f.removed}</span>
                    <IconChevronRight className="text-aro-ink-4 opacity-0 group-hover:opacity-100 transition-opacity" size={11} />
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Subagents & Fleet */}
      {sessionSubagents.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5">
              <IconLayers className="text-aro-ink-3" size={13} />
              <span className="text-aro-sm font-medium text-aro-ink">
                Subagents & Fleet ({sessionSubagents.length})
              </span>
            </div>
            <button
              className="text-aro-xs text-aro-ink-3 hover:text-aro-ink font-medium cursor-pointer"
              onClick={() => openWorkspaceTab('fleet')}
              type="button"
            >
              Open Fleet →
            </button>
          </div>

          <div className="overflow-hidden">
            {sessionSubagents.slice(0, 3).map(agent => (
              <div className="rounded-control px-2 py-1.5 flex items-center justify-between gap-2 text-aro-xs" key={agent.id}>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      'size-2 rounded-full shrink-0',
                      agent.status === 'running'
                        ? 'bg-aro-mint animate-pulse'
                        : agent.status === 'completed'
                          ? 'bg-aro-mint'
                          : agent.status === 'queued'
                            ? 'bg-aro-ink-4'
                            : 'bg-aro-rose'
                    )}
                  />
                  <span className="truncate font-medium text-aro-ink-2">
                    {agent.goal || `Subagent ${agent.id.slice(0, 8)}`}
                  </span>
                </div>
                {agent.model && (
                  <span className="text-aro-xs text-aro-ink-4 shrink-0 rounded-control bg-aro-hover px-1.5 py-0.5">
                    {agent.model}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Turn Steps / Tool Execution Ledger */}
      {toolSteps.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5">
              <IconTerminal className="text-aro-ink-3" size={13} />
              <span className="text-aro-sm font-medium text-aro-ink">
                Recent Actions ({toolSteps.length})
              </span>
            </div>
          </div>

          <div className="overflow-hidden">
            {toolSteps.slice(-5).reverse().map((step, idx) => (
              <div className="rounded-control px-2 py-1.5 flex items-center justify-between gap-2 text-aro-xs" key={idx}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn(
                    'size-2 rounded-full shrink-0',
                    step.status === 'done' ? 'bg-aro-mint' : step.status === 'error' ? 'bg-aro-rose' : 'bg-aro-cyan animate-pulse'
                  )} />
                  <span className="font-medium text-aro-ink-2 truncate">
                    {step.tool === 'mcp' ? step.name : step.tool}
                  </span>
                  {step.target && (
                    <span className="text-aro-xs text-aro-ink-4 truncate max-w-[140px]" title={step.target}>
                      {step.target}
                    </span>
                  )}
                </div>
                {step.ms != null && (
                  <span className="text-aro-xs text-aro-ink-4 shrink-0">
                    {step.ms}ms
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Checkpoints & Rollback Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <IconUndo className="text-aro-ink-3" size={13} />
            <span className="text-aro-sm font-medium text-aro-ink">
              Checkpoints ({checkpoints.length})
            </span>
          </div>
          <span className="text-aro-xs text-aro-ink-4">auto-saved</span>
        </div>

        {checkpoints.length === 0 ? (
          <div className="rounded-control border border-aro-line-soft/60 bg-aro-sunken/30 p-3 text-center">
            <p className="text-aro-xs text-aro-ink-4">{t.aroOverview.noCheckpoints}</p>
          </div>
        ) : (
          <div className="overflow-hidden">
            {checkpoints.slice(0, 4).map((cp, idx) => {
              const isRestoring = restoringHash === cp.hash

              return (
                <div className="rounded-control px-2 py-1.5 flex items-center justify-between gap-2 group" key={cp.hash + idx}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={cn('size-1.5 rounded-full shrink-0', idx === 0 ? 'bg-aro-iris' : 'bg-aro-line-strong')} />
                    <div className="min-w-0">
                      <p className="text-aro-xs text-aro-ink-2 font-medium truncate">{cp.label}</p>
                      <p className="text-aro-xs text-aro-ink-4 truncate">
                        {cp.hash.slice(0, 7)} {cp.at ? `· ${cp.at}` : ''}
                      </p>
                    </div>
                  </div>
                  <Button
                    className="shrink-0 text-aro-xs"
                    disabled={isRestoring}
                    onClick={() => void handleRestoreCheckpoint(cp.hash)}
                    size="xs"
                    variant="secondary"
                  >
                    {isRestoring ? (
                      <IconRefresh className="animate-spin mr-1" size={10} />
                    ) : (
                      <IconUndo className="mr-1" size={10} />
                    )}
                    Restore
                  </Button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <ToastHost items={items} />
    </div>
  )
}
