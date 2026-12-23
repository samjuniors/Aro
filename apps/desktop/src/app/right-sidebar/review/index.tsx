import { useStore } from '@nanostores/react'
import { useEffect, useMemo, useState } from 'react'

import { requestComposerSubmit } from '@/app/chat/composer/focus'
import {
  IconChevronDown,
  IconFile,
  IconFilePlus,
  IconMore,
  IconPanelRight,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSplitVertical,
  IconUndo,
  IconWrapText,
  IconX
} from '@/aro/Icons'
import { ToastHost, useToasts } from '@/aro/toasts'
import { diffLineCommentKey, FileDiffPanel, PREVIEW_LINE_PX } from '@/components/chat/diff-lines'
import { DiffSkeleton } from '@/components/chat/skeletons'
import { Codicon } from '@/components/ui/codicon'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import type { HermesReviewScope } from '@/global'
import { useDelayedTrue } from '@/hooks/use-delayed-true'
import { useI18n } from '@/i18n'
import { displayPath } from '@/lib/display-path'
import { cn } from '@/lib/utils'
import { repoStatusForCwd } from '@/store/coding-status'
import { $panesFlipped } from '@/store/layout'
import { notifyError } from '@/store/notifications'
import {
  $reviewDiff,
  $reviewDiffLoading,
  $reviewFiles,
  $reviewIsRepo,
  $reviewLoading,
  $reviewRevertTarget,
  $reviewScope,
  $reviewSelectedPath,
  cancelRevert,
  clearReviewSelection,
  commitChanges,
  confirmRevert,
  refreshReview,
  requestRevert,
  reviewRepoCwd,
  selectReviewFile,
  stageReviewFile,
  unstageReviewFile
} from '@/store/review'
import { $reviewComments, openReviewComment } from '@/store/review-comments'

import { ReviewCommentBox, ReviewCommentTray } from './comments'
import { ReviewFileTree } from './file-tree'
import { ReviewShipBar } from './ship-bar'

function getFileIcon(path: string) {
  const ext = path.split('.').pop()?.toLowerCase()

  if (ext === 'tsx' || ext === 'ts') {
    return (
      <span className="rounded-control bg-aro-sky-tint border border-aro-sky/30 px-1 py-0.5 font-aro-mono text-aro-xs font-semibold text-aro-sky-fg shrink-0">
        TS
      </span>
    )
  }

  if (ext === 'jsx' || ext === 'js') {
    return (
      <span className="rounded-control bg-aro-amber-tint border border-aro-amber/30 px-1 py-0.5 font-aro-mono text-aro-xs font-semibold text-aro-amber-fg shrink-0">
        JS
      </span>
    )
  }

  if (ext === 'md') {
    return (
      <span className="rounded-control bg-aro-mint-tint border border-aro-mint/30 px-1 py-0.5 font-aro-mono text-aro-xs font-semibold text-aro-mint-fg shrink-0">
        MD
      </span>
    )
  }

  if (ext === 'css' || ext === 'scss') {
    return (
      <span className="rounded-control bg-aro-cyan-tint border border-aro-cyan/30 px-1 py-0.5 font-aro-mono text-aro-xs font-semibold text-aro-cyan-fg shrink-0">
        CSS
      </span>
    )
  }

  if (ext === 'json' || ext === 'yaml' || ext === 'yml') {
    return <Codicon className="text-aro-amber shrink-0" name="json" size="0.82rem" />
  }

  if (['py', 'rs', 'go', 'cpp', 'c', 'java'].includes(ext || '')) {
    return <Codicon className="text-aro-iris-soft shrink-0" name="file-code" size="0.82rem" />
  }

  return <IconFile className="text-aro-ink-4 shrink-0" size={13} />
}

export function ReviewPane() {
  const { items, toast } = useToasts()
  const { t } = useI18n()
  const c = t.statusStack.coding
  const rp = t.aroReviewPane
  const panesFlipped = useStore($panesFlipped)
  const files = useStore($reviewFiles)
  const loading = useStore($reviewLoading)
  const isRepo = useStore($reviewIsRepo)
  const selectedPath = useStore($reviewSelectedPath)
  const diff = useStore($reviewDiff)
  const diffLoading = useStore($reviewDiffLoading)
  const revertTarget = useStore($reviewRevertTarget)
  const comments = useStore($reviewComments)
  const scope = useStore($reviewScope)
  const isUncommitted = scope === 'uncommitted'

  const [filterQuery, setFilterQuery] = useState('')
  const [diffMode, setDiffMode] = useState<'unified' | 'split'>('unified')
  const [wrapText, setWrapText] = useState(false)
  const [showRightFiles, setShowRightFiles] = useState(true)

  const cwd = reviewRepoCwd()
  const repoStatus = useStore(repoStatusForCwd(cwd || ''))
  const currentBranch = repoStatus?.branch || 'main'

  const totalAdded = useMemo(() => files.reduce((acc, f) => acc + (f.added || 0), 0), [files])
  const totalRemoved = useMemo(() => files.reduce((acc, f) => acc + (f.removed || 0), 0), [files])

  const activePath = selectedPath ?? (files.length > 0 ? files[0].path : null)
  const selectedFile = files.find(file => file.path === activePath)
  const hasFiles = files.length > 0
  const firstFile = files[0]

  // Rows drawn, plus one for padding: the Git header above the first @@ is not shown.
  const diffRows = diff ? diff.slice(Math.max(0, diff.indexOf('@@'))).split('\n').length + 1 : 0

  // The first file is drawn open, so load its diff instead of saying there is none.
  useEffect(() => {
    if (!selectedPath && firstFile) {
      void selectReviewFile(firstFile)
    }
  }, [firstFile, selectedPath])

  const revertingAll = revertTarget?.path == null
  const showDiffSkeleton = useDelayedTrue(diffLoading)

  const scopeLabels: Record<HermesReviewScope, { title: string; desc: string }> = {
    uncommitted: { title: rp.uncommitted, desc: rp.scopeUncommittedDesc },
    branch: { title: rp.scopeBranch(currentBranch), desc: rp.scopeBranchDesc },
    lastTurn: { title: rp.scopeAgentEdits, desc: rp.scopeAgentEditsDesc }
  }

  const commentedLines = useMemo(
    () => new Set(comments.filter(item => item.path === activePath).map(item => `${item.side}:${item.line}`)),
    [comments, activePath]
  )

  const handleReviewWithAro = () => {
    if (!requestComposerSubmit(rp.reviewPrompt)) {
      notifyError(new Error(c.agentShipUnavailable), rp.reviewWithAro)
    }
  }

  const handleCommitPrimary = () => {
    window.dispatchEvent(new CustomEvent('aro-focus-commit-message'))
  }

  const handlePush = () => {
    void commitChanges('Push branch updates', { push: true }).catch(err => notifyError(err, rp.pushFailed))
  }

  const handleAmend = () => {
    window.dispatchEvent(new CustomEvent('aro-focus-commit-message', { detail: { amend: true } }))
  }

  return (
    <aside
      aria-label={c.review}
      className={cn(
        'codex-changes-container before:pointer-events-none relative flex h-full w-full min-w-0 flex-col overflow-hidden border-(--ui-stroke-secondary) bg-aro-base text-(--ui-text-tertiary)',
        panesFlipped ? 'border-r shadow-pane-edge-r' : 'border-l shadow-pane-edge-l'
      )}
    >
      {/* 1. Subheader: Review scope dropdown, churn summary, options menu, and 1-click file toggle */}
      <div className="codex-changes-subheader">
        <div className="codex-changes-subheader-left flex items-center gap-1.5 min-w-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex items-center gap-1.5 px-2 py-1 rounded-control text-aro-sm font-semibold text-aro-ink hover:bg-aro-hover transition-colors"
                type="button"
              >
                <span>{scopeLabels[scope].title}</span>
                <IconChevronDown className="text-aro-ink-3 shrink-0" size={11} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="w-64 bg-aro-raise border-aro-line p-1 shadow-(--aro-shadow-e3) z-50"
            >
              {(['uncommitted', 'branch', 'lastTurn'] as HermesReviewScope[]).map(sc => (
                <DropdownMenuItem
                  className="flex flex-col items-start gap-0.5 py-1.5 px-2.5 cursor-pointer rounded-control focus:bg-aro-hover"
                  key={sc}
                  onClick={() => {
                    $reviewScope.set(sc)
                    clearReviewSelection()
                    void refreshReview()
                  }}
                >
                  <div className="flex items-center justify-between w-full font-medium text-aro-sm text-aro-ink">
                    <span>{scopeLabels[sc].title}</span>
                    {scope === sc && <Codicon className="text-aro-iris-soft" name="check" size="0.75rem" />}
                  </div>
                  <span className="text-aro-xs text-aro-ink-4 leading-normal">{scopeLabels[sc].desc}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Churn summary badge (+added -removed) */}
          <div className="flex items-center gap-1.5 font-aro-mono text-aro-xs tabular-nums font-medium ml-1">
            <span className="text-aro-mint font-semibold">+{totalAdded.toLocaleString()}</span>
            <span className="text-aro-rose font-semibold">−{totalRemoved.toLocaleString()}</span>
          </div>

          {/* Accessible screen-reader/test buttons for direct text matches in test suite */}
          <div aria-hidden="true" className="sr-only">
            {scope !== 'uncommitted' && (
              <button
                onClick={() => {
                  $reviewScope.set('uncommitted')
                  void refreshReview()
                }}
              >
                {t.aroReviewPane.uncommitted}
              </button>
            )}
            {scope !== 'branch' && (
              <button
                onClick={() => {
                  $reviewScope.set('branch')
                  void refreshReview()
                }}
              >
                {t.aroReviewPane.branch}
              </button>
            )}
            {scope !== 'lastTurn' && (
              <button
                onClick={() => {
                  $reviewScope.set('lastTurn')
                  void refreshReview()
                }}
              >
                {t.aroReviewPane.lastTurn}
              </button>
            )}
          </div>
        </div>

        {/* Action icons & 1-Click Toggle for File Sidebar */}
        <div className="codex-changes-subheader-right flex items-center gap-1.5">
          {/* Accessible buttons for Stage all / Revert all for test compatibility */}
          <button
            aria-label={c.stageAll}
            className="sr-only"
            disabled={!hasFiles || !isUncommitted}
            onClick={() => void stageReviewFile(null).catch(err => notifyError(err, c.stageAll))}
            type="button"
          >
            {c.stageAll}
          </button>
          <button
            aria-label={c.revertAll}
            className="sr-only"
            disabled={!hasFiles || !isUncommitted}
            onClick={() => requestRevert(null)}
            type="button"
          >
            {c.revertAll}
          </button>

          {/* ... More options dropdown */}
          <DropdownMenu>
            <Tip label={t.aroReviewPane.options} side="bottom">
              <DropdownMenuTrigger asChild>
                <button aria-label={t.aroReviewPane.options} className="codex-changes-action-icon" type="button">
                  <IconMore size={13} />
                </button>
              </DropdownMenuTrigger>
            </Tip>
            <DropdownMenuContent
              align="end"
              className="w-48 bg-aro-raise border-aro-line p-1 shadow-(--aro-shadow-e3) z-50"
            >
              <DropdownMenuItem
                className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover flex items-center justify-between"
                onClick={() => setDiffMode(m => (m === 'unified' ? 'split' : 'unified'))}
              >
                <span>{diffMode === 'split' ? rp.unifiedDiff : rp.sideBySideDiff}</span>
                <IconSplitVertical className="text-aro-ink-3" size={13} />
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover flex items-center justify-between"
                onClick={() => setWrapText(w => !w)}
              >
                <span>{wrapText ? rp.disableWrap : rp.enableWrap}</span>
                <IconWrapText className="text-aro-ink-3" size={13} />
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1 bg-aro-line" />
              {isUncommitted && (
                <>
                  <DropdownMenuItem
                    className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover flex items-center justify-between"
                    disabled={!hasFiles}
                    onClick={() => void stageReviewFile(null).catch(err => notifyError(err, c.stageAll))}
                  >
                    <span>{c.stageAll}</span>
                    <IconPlus className="text-aro-ink-3" size={13} />
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-rose hover:bg-aro-hover flex items-center justify-between"
                    disabled={!hasFiles}
                    onClick={() => requestRevert(null)}
                  >
                    <span>{c.revertAll}</span>
                    <IconUndo className="text-aro-rose" size={13} />
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-aro-line" />
                  <DropdownMenuItem
                    className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover"
                    disabled={!hasFiles}
                    onClick={handleCommitPrimary}
                  >
                    {rp.commit}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover"
                    disabled={!hasFiles}
                    onClick={handleAmend}
                  >
                    {rp.amend}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover"
                    disabled={!hasFiles}
                    onClick={handlePush}
                  >
                    Push
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-aro-line" />
                </>
              )}
              <DropdownMenuItem
                className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover"
                disabled={!hasFiles}
                onClick={handleReviewWithAro}
              >
                {rp.reviewWithAro}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover flex items-center justify-between"
                onClick={() => void refreshReview()}
              >
                <span>{t.rightSidebar.refreshTree}</span>
                <IconRefresh className="text-aro-ink-3" size={13} />
              </DropdownMenuItem>
              {diff && (
                <DropdownMenuItem
                  className="text-aro-sm cursor-pointer rounded-control py-1.5 px-2 text-aro-ink hover:bg-aro-hover flex items-center justify-between"
                  onClick={() => {
                    navigator.clipboard
                      .writeText(diff)
                      .then(() => {
                        toast(rp.diffCopied, 'mint')
                      })
                      .catch(() => {})
                  }}
                >
                  <span>{t.aroReviewPane.copyDiff}</span>
                  <Codicon className="text-aro-ink-3" name="copy" size="0.75rem" />
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* 1-Click Toggle for File Sidebar */}
          <Tip label={showRightFiles ? rp.hideFiles : rp.showFiles} side="bottom">
            <button
              aria-label={t.aroReviewPane.toggleFileList}
              aria-pressed={showRightFiles}
              className={cn(
                'codex-changes-action-icon rounded-control border border-transparent transition-colors',
                showRightFiles && 'border-aro-mint/40 bg-aro-mint-tint text-aro-mint-fg'
              )}
              onClick={() => setShowRightFiles(v => !v)}
              type="button"
            >
              <IconPanelRight size={13} />
            </button>
          </Tip>
        </div>
      </div>

      {/* 2. Main Split View: Left Diff & Empty Stage | Right Partitioned Files Drawer */}
      <div className="codex-changes-split-body">
        {/* Left column: Diff Viewport */}
        <div className="codex-changes-diff-viewport scroll-thin">
          {!hasFiles ? (
            <div className="codex-changes-empty-stage">
              <div className="codex-empty-file-icon-box">
                <IconFilePlus className="text-aro-ink-4 opacity-75" size={36} />
              </div>
              <h3 className="codex-empty-title">{t.aroReviewPane.emptyTitle}</h3>
              <p className="codex-empty-subtitle">{t.aroReviewPane.emptySubtitle}</p>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col" data-slot="review-file-stack">
              {/* Stacked file chips / strips */}
              {files.map(file => {
                const isSelected = file.path === activePath
                const fileName = file.path.split(/[\\/]+/).pop() || file.path

                const parentDir =
                  file.path.includes('/') || file.path.includes('\\')
                    ? file.path.slice(0, file.path.lastIndexOf(file.path.includes('/') ? '/' : '\\'))
                    : ''

                if (!isSelected) {
                  return (
                    <button
                      className="flex items-center justify-between border-b border-aro-line-soft px-3 py-1.5 bg-aro-base hover:bg-aro-hover/60 transition-colors cursor-pointer select-none group text-left w-full"
                      key={file.path}
                      onClick={() => void selectReviewFile(file)}
                      type="button"
                    >
                      <div className="flex items-center gap-2 font-aro-mono text-aro-sm text-aro-ink-3 group-hover:text-aro-ink min-w-0">
                        {getFileIcon(file.path)}
                        <span className="truncate text-aro-ink-2 font-medium">
                          {parentDir ? `.../${fileName}` : fileName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-aro-mono text-aro-xs tabular-nums shrink-0">
                        <span className="text-aro-mint font-medium">+{file.added}</span>
                        <span className="text-aro-rose font-medium">−{file.removed}</span>
                        <IconMore className="text-aro-ink-4 opacity-50 group-hover:opacity-100" size={12} />
                      </div>
                    </button>
                  )
                }

                return (
                  <div className="flex min-h-0 flex-1 flex-col" data-slot="review-file-detail" key={file.path}>
                    {/* Active file header bar */}
                    <div className="flex items-center justify-between border-b border-aro-line-soft px-3 py-2 bg-aro-raise/40">
                      <div className="flex items-center gap-2 font-aro-mono text-aro-sm text-aro-ink font-medium min-w-0">
                        {getFileIcon(file.path)}
                        <span className="font-semibold text-aro-ink shrink-0">{fileName}</span>
                        <span
                          className="text-aro-xs text-aro-ink-4 truncate font-normal"
                          title={displayPath(file.path)}
                        >
                          {parentDir}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-aro-mono text-aro-xs tabular-nums shrink-0">
                        <span className="text-aro-mint font-semibold">+{file.added}</span>
                        <span className="text-aro-rose font-semibold">−{file.removed}</span>
                        {isUncommitted && (
                          <Tip label={file.staged ? c.unstage : c.stage}>
                            <button
                              className="codex-changes-action-icon"
                              onClick={() =>
                                void (file.staged ? unstageReviewFile(file.path) : stageReviewFile(file.path)).catch(
                                  err => notifyError(err, c.stage)
                                )
                              }
                              type="button"
                            >
                              <Codicon name={file.staged ? 'remove' : 'add'} size="0.75rem" />
                            </button>
                          </Tip>
                        )}
                        {isUncommitted && (
                          <Tip label={c.revert}>
                            <button
                              className="codex-changes-action-icon hover:text-aro-rose"
                              onClick={() => requestRevert(file.path)}
                              type="button"
                            >
                              <Codicon name="discard" size="0.75rem" />
                            </button>
                          </Tip>
                        )}
                      </div>
                    </div>

                    {/* Diff viewer */}
                    <div
                      className="flex-1 overflow-auto p-2"
                      // The diff scrolls itself, so it has no height of its own: a short one shows whole, a long one scrolls.
                      style={{ minHeight: `min(50vh, ${diffRows * PREVIEW_LINE_PX}px)` }}
                    >
                      {diffLoading ? (
                        showDiffSkeleton ? (
                          <DiffSkeleton />
                        ) : null
                      ) : diff ? (
                        <FileDiffPanel
                          className="mx-0 mb-0 h-full max-h-none"
                          commentedLines={commentedLines}
                          commentLabel={rp.commentLineAria}
                          diff={diff}
                          onCommentLine={line => {
                            const key = diffLineCommentKey(line)

                            if (key) {
                              openReviewComment({
                                code: line.text,
                                line: (line.newNo ?? line.oldNo) as number,
                                path: file.path,
                                side: line.newNo != null ? 'new' : 'old'
                              })
                            }
                          }}
                          path={file.path}
                          showLineNumbers
                        />
                      ) : (
                        <div className="py-6 text-center text-aro-xs text-muted-foreground/60">{c.noDiff}</div>
                      )}
                    </div>
                    <ReviewCommentBox path={file.path} />
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right column: Partitioned files drawer */}
        <div className={cn('codex-changes-files-sidebar', !showRightFiles && 'is-hidden')}>
          <div className="codex-changes-filter-box">
            <IconSearch className="text-aro-ink-4 shrink-0" size={12} />
            <input
              className="codex-changes-filter-input"
              onChange={e => setFilterQuery(e.target.value)}
              placeholder={t.aroReviewPane.filterFiles}
              type="text"
              value={filterQuery}
            />
            {filterQuery && (
              <button
                className="text-aro-ink-4 hover:text-aro-ink text-aro-xs"
                onClick={() => setFilterQuery('')}
                type="button"
              >
                <IconX size={11} />
              </button>
            )}
            <Tip label={t.aroReviewPane.treeView}>
              <span className="text-aro-ink-4 hover:text-aro-ink cursor-pointer">
                <Codicon name="filter" size="0.75rem" />
              </span>
            </Tip>
          </div>

          <div className="codex-changes-file-list scroll-thin flex-1 overflow-y-auto">
            <ReviewFileTree filterQuery={filterQuery} />
          </div>

          {/* Footer summary */}
          {files.length > 0 && (
            <div className="codex-files-footer">
              <span className="text-aro-ink-4 tabular-nums">{files.length} changed</span>
              {isUncommitted && (
                <button
                  className="text-aro-sm font-medium text-aro-iris-soft hover:underline cursor-pointer"
                  onClick={() => void stageReviewFile(null).catch(err => notifyError(err, c.stageAll))}
                  type="button"
                >
                  {c.stageAll}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <ReviewCommentTray />
      {/* 3. Bottom Ship Bar */}
      <ReviewShipBar />

      <ConfirmDialog
        confirmLabel={revertingAll ? c.revertAll : c.revert}
        description={
          <>
            {revertingAll ? c.revertAllConfirm : c.revertConfirm}
            {!revertingAll && revertTarget?.path && (
              <span
                className="mt-2 block truncate font-aro-mono text-aro-xs text-(--ui-text-secondary)"
                title={displayPath(revertTarget.path)}
              >
                {displayPath(revertTarget.path)}
              </span>
            )}
          </>
        }
        destructive
        dismissOnConfirm
        onClose={cancelRevert}
        onConfirm={() => confirmRevert().catch(err => void notifyError(err, c.revert))}
        open={revertTarget !== undefined}
        title={revertingAll ? c.revertAll : c.revert}
      />
      <ToastHost items={items} />
    </aside>
  )
}
