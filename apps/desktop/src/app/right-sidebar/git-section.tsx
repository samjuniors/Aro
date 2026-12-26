import { useStore } from '@nanostores/react'
import { useCallback } from 'react'

import { IconBranch, IconPlus } from '@/aro/Icons'
import { Badge, Button, Panel } from '@/aro/ui'
import { EmptyState } from '@/components/ui/empty-state'
import { useI18n } from '@/i18n'
import { samePath } from '@/lib/same-path'
import { cn } from '@/lib/utils'
import { openWorktreeDialog, repoStatusForCwd, repoWorktreesForCwd } from '@/store/coding-status'
import { openFolderAsProject } from '@/store/projects'
import { $focusedWorkspaceCwd } from '@/store/session-states'

export function GitSection() {
  const { t } = useI18n()
  const cwd = useStore($focusedWorkspaceCwd)
  const status = useStore(repoStatusForCwd(cwd))
  const worktrees = useStore(repoWorktreesForCwd(cwd))

  const handleOpenWorktreeDialog = useCallback(() => {
    void openWorktreeDialog({ repoPath: cwd || undefined })
  }, [cwd])

  const handleSwitchWorktree = useCallback((path: string) => {
    void openFolderAsProject(path)
  }, [])

  if (!status) {
    return (
      <EmptyState
        className="h-full"
        description="Open a folder containing a Git repository to view branches, worktrees, and working tree changes."
        icon="git-branch"
        title={t.aroPanels.noRepo}
      />
    )
  }

  const branchName = status.detached ? 'HEAD (detached)' : status.branch || 'HEAD'
  const dirtyCount = status.changed ?? 0
  const ahead = status.ahead ?? 0
  const behind = status.behind ?? 0

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
      {/* Current branch status */}
      <Panel className="p-3">
        <div className="flex items-center gap-2">
          <IconBranch className="text-aro-ink-2" size={13} />
          <span className="truncate text-aro-sm font-medium text-aro-ink-2">
            {branchName}
          </span>
          <span className="ml-auto text-aro-xs tabular-nums text-aro-ink-4">
            ↑{ahead} · ↓{behind}
          </span>
        </div>

        <div className="mt-2 flex items-center justify-between text-aro-sm text-aro-ink-3">
          <span>
            {dirtyCount === 0 ? (
              <span className="text-aro-mint">{t.aroPanels.treeClean}</span>
            ) : (
              <span className="tabular-nums">
                {status.staged ?? 0} staged · {status.unstaged ?? 0} unstaged · {status.untracked ?? 0} new
              </span>
            )}
          </span>
        </div>

        <div className="mt-3 flex gap-1.5">
          <Button
            className="flex-1"
            icon={IconPlus}
            onClick={handleOpenWorktreeDialog}
            size="xs"
            variant="secondary"
          >
            Branch / Worktree
          </Button>
        </div>
      </Panel>

      {/* Worktrees list */}
      <Panel>
        <div className="flex items-center justify-between border-b border-aro-line-soft px-2.5 py-2">
          <span className="text-aro-xs font-medium text-aro-ink-4">
            Worktrees
          </span>
          <Badge className="text-aro-xs tabular-nums" tone="neutral">
            {worktrees.length} total
          </Badge>
        </div>

        <div className="space-y-0.5 p-1">
          {worktrees.length === 0 ? (
            <div className="p-2 text-center text-aro-xs text-aro-ink-4">
              Single checkout (main worktree)
            </div>
          ) : (
            worktrees.map(wt => {
              const isCurrent = cwd && samePath(wt.path, cwd)
              const wtBranch = wt.branch || wt.path.split(/[\\/]+/).pop() || wt.path

              return (
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-aro-sm transition-colors',
                    isCurrent ? 'bg-aro-hover text-aro-ink' : 'text-aro-ink-2 hover:bg-aro-hover/60'
                  )}
                  key={wt.path}
                >
                  <IconBranch
                    className={cn('shrink-0', isCurrent ? 'text-aro-ink-2' : 'text-aro-ink-4')}
                    size={11}
                  />
                  <div className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{wtBranch}</span>
                    {wt.isMain && (
                      <span className="ml-1.5 text-aro-xs text-aro-ink-4">(main)</span>
                    )}
                  </div>
                  {isCurrent ? (
                    <Badge className="text-aro-xs">
                      current
                    </Badge>
                  ) : (
                    <Button
                      className="h-5 px-1.5 text-aro-xs"
                      onClick={() => handleSwitchWorktree(wt.path)}
                      size="xs"
                      variant="ghost"
                    >
                      Open
                    </Button>
                  )}
                </div>
              )
            })
          )}
        </div>
      </Panel>
    </div>
  )
}
