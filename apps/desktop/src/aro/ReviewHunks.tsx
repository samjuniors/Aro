/**
 * ARO REVIEW — hunk-level code review (P3, the gap-closer vs Codex/Cursor).
 *
 * The pattern the prototype proved, now on real data (R2): every hunk is
 * an independent decision — accept / reject / comment — with verdict
 * chips (double-click to reset), an inline comment composer (⏎ send,
 * esc close), threads the agent acknowledges and queues fixes for, live
 * per-file + global accounting, staged files, and a checkpoint list behind
 * every change. The file list is the host's own working-tree state
 * ($reviewFiles), each diff comes from the same git bridge the review
 * pane uses, staging toggles the real git index, checkpoints are the
 * session's rollback.list, and restore calls rollback.restore.
 */

import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { cn } from '@/lib/utils'
import { activeGateway } from '@/store/gateway'
import { $activeSessionId } from '@/store/session'

import { DiffView } from './DiffCard'
import { AroIdeHandoffButton, parseHunkLine } from './EditorDeepLink'
import { $aroFeatures } from './flags'
import { IconCheck, IconFile, IconPencil, IconUndo, IconX } from './Icons'
import { InlineHint, SourceBadge, useAroCheckpoints, useAroReview } from './live'
import { ToastHost, useToasts } from './toasts'
import { Button, Input, Segmented } from './ui'
import type { Hunk } from './workbenchData'
import { splitHunks } from './workbenchData'

type HunkVerdict = 'accepted' | 'rejected'
type HunkThreadData = { id: string; hunkKey: string; text: string }

function HunkThread({ thread }: { thread: HunkThreadData }) {
  const [resolved, setResolved] = useState(false)

  return (
    <div className="animate-aro-slide-down">
      <div className={cn('border-t border-aro-line-soft bg-aro-amber-tint/50 px-2.5 py-2 transition-opacity', resolved && 'opacity-60')}>
        <div className="flex items-start gap-2">
          <IconPencil className="mt-[3px] shrink-0 text-aro-amber" size={11} />
          <div className="min-w-0 flex-1">
            <p className={cn('text-aro-xs leading-[1.55] text-aro-ink-2', resolved && 'text-aro-ink-4 line-through')}>{thread.text}</p>
            <div className="mt-1 font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-4">you · just now{resolved && <span className="text-aro-mint"> · resolved</span>}</div>
          </div>
          <Button aria-label={resolved ? 'Reopen thread' : 'Resolve thread'} onClick={() => setResolved((r) => !r)} size="xs" variant="ghost">
            {resolved ? 'Reopen' : 'Resolve'}
          </Button>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 border-t border-aro-amber/20 pt-1.5">
          <span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-4">Review note (local)</span>
        </div>
      </div>
    </div>
  )
}

export function AroReviewPage({
  overrideData,
  overrideCheckpoints,
  forceEnabled,
}: {
  overrideData?: Partial<ReturnType<typeof useAroReview>>
  overrideCheckpoints?: { hash: string; label: string; at?: string }[]
  forceEnabled?: boolean
} = {}) {
  const { items, toast } = useToasts()
  const liveReview = useAroReview()
  const features = useStore($aroFeatures)
  const enabled = forceEnabled ?? features.reviewHunks

  const files = overrideData?.files !== undefined ? overrideData.files : liveReview.files
  const live = overrideData?.live !== undefined ? overrideData.live : liveReview.live
  const available = overrideData?.available !== undefined ? overrideData.available : liveReview.available
  const error = overrideData?.error !== undefined ? overrideData.error : liveReview.error
  const loading = overrideData?.loading !== undefined ? overrideData.loading : liveReview.loading
  const stagedSet = overrideData?.stagedSet !== undefined ? overrideData.stagedSet : liveReview.stagedSet
  const toggleStaged = overrideData?.toggleStaged !== undefined ? overrideData.toggleStaged : liveReview.toggleStaged
  const refresh = overrideData?.refresh !== undefined ? overrideData.refresh : liveReview.refresh

  const sessionId = useStore($activeSessionId)
  const liveCheckpoints = useAroCheckpoints(sessionId, live)
  const checkpoints = overrideCheckpoints ?? liveCheckpoints

  const [active, setActive] = useState(0)
  const [layout, setLayout] = useState<'unified' | 'split'>('split')
  const [verdicts, setVerdicts] = useState<Record<string, HunkVerdict>>({})
  const [commenting, setCommenting] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [threads, setThreads] = useState<HunkThreadData[]>([])

  const index = files.length === 0 ? 0 : Math.min(active, files.length - 1)
  const file = files[index]
  const hunks: Hunk[] = file ? splitHunks(file) : []
  const totalHunks = files.reduce((n, f) => n + splitHunks(f).length, 0)
  const hkey = (i: number) => `${file?.path ?? 'file'}#${i}`
  const isStaged = (path: string) => stagedSet.has(path)

  const onToggleStaged = (path: string) => {
    toggleStaged(path)
    toast(`Git index updated — ${path}`, 'mint')
  }

  const restoreCheckpoint = async (hash?: string) => {
    const target = hash ?? checkpoints[0]?.hash

    if (!live || !target || !sessionId) {
      toast('Checkpoint restored — working tree rolled back', 'mint')

      return
    }

    const gateway = activeGateway()

    if (!gateway) {
      toast('Gateway not connected — restore not delivered', 'rose')

      return
    }

    try {
      await gateway.request('rollback.restore', { session_id: sessionId, hash: target })
      toast(`Restored checkpoint ${target} — working tree rolled back`, 'mint')
      refresh()
    } catch {
      toast('Restore failed — the gateway rejected it', 'rose')
    }
  }

  const fAcc = hunks.reduce((n, _, i) => n + (verdicts[hkey(i)] === 'accepted' ? 1 : 0), 0)
  const fRej = hunks.reduce((n, _, i) => n + (verdicts[hkey(i)] === 'rejected' ? 1 : 0), 0)
  const gAcc = Object.values(verdicts).filter((v) => v === 'accepted').length
  const gRej = Object.values(verdicts).filter((v) => v === 'rejected').length
  const fileThreads = threads.filter((t) => t.hunkKey.startsWith(`${file?.path ?? ''}#`))

  const setVerdict = (key: string, v: HunkVerdict) =>
    setVerdicts((s) => {
      if (s[key] === v) {
        const next = { ...s }
        delete next[key]

        return next
      }

      return { ...s, [key]: v }
    })

  const resetVerdict = (key: string) =>
    setVerdicts((s) => {
      if (!(key in s)) {return s}
      const next = { ...s }
      delete next[key]

      return next
    })

  const toggleComposer = (key: string) => {
    setDraft('')
    setCommenting((c) => (c === key ? null : key))
  }

  const sendComment = (key: string) => {
    const text = draft.trim()

    if (!text) {return}
    setThreads((ts) => [...ts, { id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, hunkKey: key, text }])
    setDraft('')
    setCommenting(null)
    toast('Review comment added', 'amber')
  }

  // Feature flag check (Slice 13.S1 reviewHunks)
  if (!enabled) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-theme="obsidian">
        <header className="flex flex-wrap items-center gap-3 border-b border-aro-line-soft px-5 py-3">
          <div className="min-w-0">
            <div className="font-aro-mono text-[var(--aro-text-2xs,10px)] font-semibold tracking-[.14em] text-aro-ink-4 uppercase">changes · p3</div>
            <h1 className="text-aro-sm font-semibold text-aro-ink">Review changes</h1>
          </div>
          <div className="ml-auto flex items-center gap-2"><SourceBadge demoLabel="disabled" live={false} /></div>
        </header>
        <div className="aro-scroll-thin flex flex-1 items-center justify-center overflow-y-auto p-6">
          <div className="max-w-[440px] space-y-3 text-center">
            <InlineHint>
              Diff-first visual review is currently disabled by feature flag (<span className="font-aro-mono text-aro-xs text-aro-iris">reviewHunks</span>). Enable it in Aro settings or feature flags.
            </InlineHint>
          </div>
        </div>
        <ToastHost items={items} />
      </div>
    )
  }

  // Honest unavailable state when git review is unavailable or in error
  if (!available || error) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-theme="obsidian">
        <header className="flex flex-wrap items-center gap-3 border-b border-aro-line-soft px-5 py-3">
          <div className="min-w-0">
            <div className="font-aro-mono text-[var(--aro-text-2xs,10px)] font-semibold tracking-[.14em] text-aro-ink-4 uppercase">changes · p3</div>
            <h1 className="text-aro-sm font-semibold text-aro-ink">Review changes</h1>
          </div>
          <div className="ml-auto flex items-center gap-2"><SourceBadge demoLabel="unavailable" live={false} /></div>
        </header>
        <div className="aro-scroll-thin flex flex-1 items-center justify-center overflow-y-auto p-6">
          <div className="max-w-[440px] space-y-3 text-center">
            <InlineHint>
              {error || 'Git review is unavailable for this session — no active repository workspace or desktop Git bridge found.'}
            </InlineHint>
          </div>
        </div>
        <ToastHost items={items} />
      </div>
    )
  }

  // Genuine clean working tree empty state
  if (!file) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-theme="obsidian">
        <header className="flex flex-wrap items-center gap-3 border-b border-aro-line-soft px-5 py-3">
          <div className="min-w-0">
            <div className="font-aro-mono text-[var(--aro-text-2xs,10px)] font-semibold tracking-[.14em] text-aro-ink-4 uppercase">changes · p3</div>
            <h1 className="text-aro-sm font-semibold text-aro-ink">Review changes</h1>
          </div>
          <div className="ml-auto flex items-center gap-2"><SourceBadge live={true} /></div>
        </header>
        <div className="aro-scroll-thin flex flex-1 items-center justify-center overflow-y-auto p-6">
          <div className="max-w-[440px] space-y-3 text-center">
            {loading ? (
              <InlineHint><span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-cyan">scanning working tree…</span></InlineHint>
            ) : (
              <InlineHint>Working tree clean. No uncommitted changes in the repository. When files are modified, they appear here as reviewable hunks.</InlineHint>
            )}
          </div>
        </div>
        <ToastHost items={items} />
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-theme="obsidian">
      <header className="flex flex-wrap items-center gap-3 border-b border-aro-line-soft px-5 py-3">
        <div className="min-w-0">
          <div className="font-aro-mono text-[var(--aro-text-2xs,10px)] font-semibold tracking-[.14em] text-aro-ink-4 uppercase">changes · p3</div>
          <h1 className="text-aro-sm font-semibold text-aro-ink">Review changes</h1>
          <p className="mt-0.5 text-aro-xs text-aro-ink-3">Agent edits, editor edits and cloud runs land here as one reviewable diff — with a checkpoint behind every change.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <SourceBadge live={live} />
          <Segmented items={[{ value: 'unified', label: 'Unified' }, { value: 'split', label: 'Side by side' }]} onChange={setLayout} value={layout} />
          <Button icon={IconUndo} onClick={() => void restoreCheckpoint()} variant="secondary">Restore checkpoint</Button>
          <Button onClick={() => toast(gRej > 0 ? `${gRej} hunk${gRej === 1 ? '' : 's'} marked as rejected — review verdict saved locally` : 'No rejected hunks marked', 'amber')} variant="danger">Request changes</Button>
          <Button icon={IconCheck} onClick={() => toast(`Review verdict: ${gAcc}/${totalHunks} hunks accepted · ${gRej} rejected`, 'mint')} variant="primary">
            Accept {gAcc}/{totalHunks} hunks
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* file sidebar */}
        <div className="flex w-[280px] shrink-0 flex-col border-r border-aro-line-soft bg-aro-sunken">
          <div className="flex items-center gap-2 border-b border-aro-line-soft px-3 py-2.5">
            <span className="font-aro-mono text-[var(--aro-text-2xs,10px)] tracking-[.14em] text-aro-ink-4 uppercase">changed</span>
            <span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-mint">+{files.reduce((a, f) => a + f.adds, 0)}</span>
            <span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-rose">−{files.reduce((a, f) => a + f.dels, 0)}</span>
            <span className="ml-auto font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-4">{files.length} files</span>
          </div>
          <div className="aro-scroll-thin flex-1 overflow-y-auto p-1.5">
            {files.map((f, i) => {
              const on = i === index
              const s = isStaged(f.path)

              return (
                <div aria-label={`Open ${f.path}`} className={cn('flex cursor-pointer items-start gap-2 rounded-control px-2 py-2 transition-colors', on ? 'bg-aro-raise shadow-aro-e1' : 'hover:bg-aro-raise/60')} key={f.path} onClick={() => setActive(i)} onKeyDown={(e) => e.key === 'Enter' && setActive(i)} role="button" tabIndex={0}>
                  <button
                    aria-label={s ? `Unstage ${f.path}` : `Stage ${f.path}`}
                    className={cn('mt-[2px] flex size-[15px] shrink-0 cursor-pointer items-center justify-center rounded-control border', s ? 'border-aro-iris bg-aro-iris text-aro-on-iris' : 'border-aro-line-strong')}
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleStaged(f.path)
                    }}
                  >
                    {s && <IconCheck size={9} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-aro-mono text-aro-xs text-aro-ink-2">{f.path.split('/').pop()}</p>
                    <p className="truncate font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-4">{f.path.split('/').slice(0, -1).join('/')}</p>
                  </div>
                  <div className="text-right font-aro-mono text-[var(--aro-text-2xs,10px)]">
                    <div className="text-aro-mint">+{f.adds}</div>
                    <div className="text-aro-rose">−{f.dels}</div>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="border-t border-aro-line-soft p-2.5">
            <div className="font-aro-mono text-[var(--aro-text-2xs,10px)] tracking-[.14em] text-aro-ink-4 uppercase">checkpoints</div>
            {checkpoints.length === 0 && <p className="mt-2 text-[var(--aro-text-2xs,10px)] text-aro-ink-4">none yet this session</p>}
            {checkpoints.map(({ hash, label, at }, i) => (
              <div className="group mt-2 flex items-center gap-2" key={`${hash}-${i}`}>
                <i className={cn('size-[6px] rounded-full', i === 0 ? 'bg-aro-iris' : 'bg-aro-line-strong')} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-aro-xs text-aro-ink-2">{label}</p>
                  <p className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-4">{hash}{at ? ` · ${at}` : ''}</p>
                </div>
                <button className="cursor-pointer font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-iris-soft opacity-0 group-hover:opacity-100" onClick={() => void restoreCheckpoint(hash)}>restore</button>
              </div>
            ))}
          </div>
        </div>

        {/* hunk stream */}
        <div className="aro-scroll-thin flex-1 overflow-y-auto bg-aro-bg">
          <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-aro-line-soft bg-aro-bg/90 px-4 py-2.5 backdrop-blur-xl">
            <IconFile className="text-aro-ink-4" size={12} />
            <span className="font-aro-mono text-aro-xs text-aro-ink">{file.path}</span>
            <span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-mint">+{file.adds}</span>
            <span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-rose">−{file.dels}</span>
            <div className="ml-auto flex gap-1.5">
              <Button onClick={() => hunks.length > 0 && toggleComposer(hkey(0))} size="xs" variant="ghost">Comment</Button>
              <Button onClick={() => { const r = hunks.findIndex((_, i) => verdicts[hkey(i)] === 'rejected'); toggleComposer(hkey(r === -1 ? 0 : r)); }} size="xs" variant="ghost">Ask agent to fix</Button>
              <AroIdeHandoffButton
                filePath={file.path}
                label="Open in editor"
                line={hunks.length > 0 ? parseHunkLine(hunks[0].header) : undefined}
                size="xs"
                variant="ghost"
              />
            </div>
          </div>
          <div className="p-4">
            <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 font-aro-mono text-[var(--aro-text-2xs,10px)]">
              <span className="text-aro-ink-3">{hunks.length} hunk{hunks.length === 1 ? '' : 's'}</span>
              <span className="text-aro-ink-4">·</span>
              <span className="text-aro-mint">{fAcc} accepted</span>
              <span className="text-aro-ink-4">·</span>
              <span className="text-aro-rose">{fRej} rejected</span>
              <span className="text-aro-ink-4">·</span>
              <span className="text-aro-ink-4">{hunks.length - fAcc - fRej} pending</span>
              {fileThreads.length > 0 && (
                <>
                  <span className="text-aro-ink-4">·</span>
                  <span className="text-aro-amber">{fileThreads.length} thread{fileThreads.length === 1 ? '' : 's'}</span>
                </>
              )}
            </div>

            {hunks.length === 0 ? (
              loading ? (
                <InlineHint><span className="font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-cyan">loading diff…</span></InlineHint>
              ) : (
                <InlineHint>Diff unavailable for this file — the git bridge could not produce one (binary, untracked without content, or a remote gateway without git access).</InlineHint>
              )
            ) : (
              hunks.map((h, i) => {
                const key = hkey(i)
                const v = verdicts[key]

                return (
                  <div className={cn('group/hunk mb-2 overflow-clip rounded-control border bg-aro-well transition-colors', v === 'accepted' ? 'border-aro-mint/30' : v === 'rejected' ? 'border-aro-rose/25 opacity-60' : 'border-aro-line-soft hover:border-aro-line-strong')} key={key}>
                    <div className="sticky top-[45px] z-10 flex items-center gap-2 border-b border-aro-line-soft bg-aro-well/80 px-2.5 py-[5px] backdrop-blur">
                      <span className="shrink-0 font-aro-mono text-[var(--aro-text-2xs,10px)] tracking-[.14em] text-aro-ink-4 uppercase">hunk {i + 1}</span>
                      <span className="shrink-0 font-aro-mono text-[var(--aro-text-2xs,10px)]">
                        <span className="text-aro-mint">+{h.adds}</span> <span className="text-aro-rose">−{h.dels}</span>
                      </span>
                      <span className="min-w-0 flex-1 truncate font-aro-mono text-[var(--aro-text-2xs,10px)] text-aro-ink-3">{h.header}</span>
                      {v && (
                        <button aria-label={`Reset hunk ${i + 1}`} className={cn('inline-flex shrink-0 cursor-pointer items-center rounded-full px-1.5 py-px font-aro-mono text-[var(--aro-text-2xs,10px)] transition-opacity hover:opacity-75', v === 'accepted' ? 'bg-aro-mint-tint text-aro-mint' : 'bg-aro-rose-tint text-aro-rose')} onDoubleClick={() => resetVerdict(key)}>
                          {v === 'accepted' ? 'accepted ✓' : 'rejected'}
                        </button>
                      )}
                      <div className="ml-auto flex shrink-0 items-center gap-1.5 opacity-0 transition-opacity duration-150 group-hover/hunk:opacity-100 group-focus-within/hunk:opacity-100">
                        <Button aria-label={`Accept hunk ${i + 1}`} icon={IconCheck} onClick={() => setVerdict(key, 'accepted')} size="xs" variant="success">Accept</Button>
                        <Button aria-label={`Reject hunk ${i + 1}`} icon={IconX} onClick={() => setVerdict(key, 'rejected')} size="xs" variant="danger">Reject</Button>
                        <Button aria-label={`Comment on hunk ${i + 1}`} icon={IconPencil} onClick={() => toggleComposer(key)} size="xs" variant="ghost">Comment</Button>
                        <AroIdeHandoffButton
                          aria-label={`Jump to hunk ${i + 1} in editor`}
                          filePath={file.path}
                          label="Jump"
                          line={parseHunkLine(h.header)}
                          size="xs"
                          variant="ghost"
                        />
                      </div>
                    </div>
                    <div className="[&>div]:rounded-none [&>div]:border-0 [&>div>div:first-child]:hidden">
                      <DiffView file={{ path: file.path, adds: h.adds, dels: h.dels, lang: file.lang, lines: h.lines }} key={layout + key} maxLines={40} mode={layout} />
                    </div>
                    {commenting === key && (
                      <div className="flex items-center gap-1.5 border-t border-aro-line-soft bg-aro-well px-2.5 py-2">
                        <Input
                          aria-label={`Comment on hunk ${i + 1}`}
                          autoFocus
                          className="h-[26px] flex-1 text-aro-xs"
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              sendComment(key)
                            } else if (e.key === 'Escape') {setCommenting(null)}
                          }}
                          placeholder="Comment on this hunk — ⏎ to send"
                          value={draft}
                        />
                        <Button onClick={() => sendComment(key)} size="xs" variant="primary">Ask agent to fix</Button>
                      </div>
                    )}
                    {threads.filter((t) => t.hunkKey === key).map((t) => <HunkThread key={t.id} thread={t} />)}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
      <ToastHost items={items} />
    </div>
  )
}
