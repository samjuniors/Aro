'use client'

import { type ToolCallMessagePartProps, useAuiState } from '@assistant-ui/react'
import { useStore } from '@nanostores/react'
import { type FC, type ReactNode, useMemo } from 'react'

import {
  IconChevronDown,
  IconCode,
  IconEye,
  IconFile,
  IconGlobe,
  IconList,
  IconMcp,
  IconSearch,
  IconTerminal,
  IconX
} from '@/aro/Icons'
import { Badge } from '@/aro/ui'
import { ToolFallback } from '@/components/assistant-ui/tool/fallback'
import {
  buildToolView,
  countDiffLineStats,
  fileEditPath,
  inlineDiffFromResult,
  isFileEditTool,
  looksRedundant,
  parseMaybeObject,
  toolEntryDisclosureId
} from '@/components/assistant-ui/tool/fallback-model'
import type { ToolPart, ToolStatus, ToolTone, ToolView } from '@/components/assistant-ui/tool/fallback-model/types'
import { FoldToolBodiesContext } from '@/components/assistant-ui/tool/fold-context'
import { useI18n } from '@/i18n'
import { firstStringField } from '@/lib/text'
import { toolResultRecord } from '@/lib/tool-result-metadata'
import { cn } from '@/lib/utils'
import { $toolRowDismissed, dismissToolRow } from '@/store/tool-dismiss'
import { $hideCodeDiffs, $toolDisclosureOpen, $toolViewMode, setToolDisclosureOpen } from '@/store/tool-view'

/**
 * A2 — the prototype's ToolCard grammar over the REAL Hermes tool row.
 *
 * The host `ToolFallback` stays mounted as the body engine (inline diffs,
 * search results, vision images, split stdout/stderr, ANSI, technical payload
 * view — every working surface is preserved); its own disclosure header is
 * visually retired and this card's OLYQA header drives the SAME persisted
 * disclosure store, so open/closed state stays shared with every other
 * consumer (the approval card's jump-to-tool, the run grouping, the
 * `$toolViewMode`/`$hideCodeDiffs` prefs).
 *
 * Prototype source: `prototype/src/workbench/components/Transcript.tsx`
 * ToolCard — 20px tone icon tile, mono uppercase label, mono target, running
 * dot / duration / failed badge, hover border on the header. The Hermes
 * run-grouping behaviour (summary lines, live ticker, collapse) is upstream
 * of this component and unchanged.
 */

type AroToolCardProps = ToolCallMessagePartProps & {
  completedAt?: number
  timestamp?: number
} & Pick<ToolPart, 'innerToolName' | 'interrupted' | 'toolResultMetadata'>

type AroToolIcon = FC<{ size?: number; className?: string }>

interface AroToolMeta {
  icon: AroToolIcon
  label: string
  /** The label while the call is still going; absent when the label names a place, not an action. */
  live?: string
  tone: string
}

const ARO_TOOL_META: Record<string, AroToolMeta> = {
  browser_click: { icon: IconGlobe, label: 'Browser', tone: 'text-aro-sky' },
  browser_fill: { icon: IconGlobe, label: 'Browser', tone: 'text-aro-sky' },
  browser_navigate: { icon: IconGlobe, label: 'Browser', tone: 'text-aro-sky' },
  browser_snapshot: { icon: IconGlobe, label: 'Browser', tone: 'text-aro-sky' },
  browser_take_screenshot: { icon: IconGlobe, label: 'Browser', tone: 'text-aro-sky' },
  browser_type: { icon: IconGlobe, label: 'Browser', tone: 'text-aro-sky' },
  cronjob: { icon: IconList, label: 'Routine', tone: 'text-aro-amber' },
  edit_file: { icon: IconCode, label: 'Edited', live: 'Editing', tone: 'text-aro-iris-soft' },
  execute_code: { icon: IconTerminal, label: 'Ran code', live: 'Running code', tone: 'text-aro-cyan' },
  list_files: { icon: IconFile, label: 'Read', live: 'Reading', tone: 'text-aro-sky' },
  memory: { icon: IconMcp, label: 'Memory', tone: 'text-aro-mint' },
  patch: { icon: IconCode, label: 'Edited', live: 'Editing', tone: 'text-aro-iris-soft' },
  read_file: { icon: IconFile, label: 'Read', live: 'Reading', tone: 'text-aro-sky' },
  search_files: { icon: IconSearch, label: 'Searched', live: 'Searching', tone: 'text-aro-plum' },
  session_search_recall: { icon: IconSearch, label: 'Recalled', live: 'Recalling', tone: 'text-aro-plum' },
  terminal: { icon: IconTerminal, label: 'Ran', live: 'Running', tone: 'text-aro-cyan' },
  todo: { icon: IconList, label: 'Plan', tone: 'text-aro-amber' },
  vision_analyze: { icon: IconEye, label: 'Looked at', live: 'Looking at', tone: 'text-aro-sky' },
  web_extract: { icon: IconGlobe, label: 'Read page', live: 'Reading page', tone: 'text-aro-sky' },
  web_search: { icon: IconGlobe, label: 'Searched', live: 'Searching', tone: 'text-aro-plum' },
  write_file: { icon: IconCode, label: 'Wrote', live: 'Writing', tone: 'text-aro-iris-soft' }
}

// Unknown tools fall back on the host view model's tone classification so
// every real tool name (incl. new backend tools) still gets a tile.
const TONE_FALLBACK: Record<ToolTone, AroToolMeta> = {
  agent: { icon: IconMcp, label: 'Tool', tone: 'text-aro-mint' },
  browser: { icon: IconGlobe, label: 'Browser', tone: 'text-aro-sky' },
  default: { icon: IconMcp, label: 'Tool', tone: 'text-aro-mint' },
  file: { icon: IconFile, label: 'File', tone: 'text-aro-sky' },
  image: { icon: IconEye, label: 'Image', tone: 'text-aro-sky' },
  terminal: { icon: IconTerminal, label: 'Ran', live: 'Running', tone: 'text-aro-cyan' },
  web: { icon: IconGlobe, label: 'Searched', live: 'Searching', tone: 'text-aro-plum' }
}

/** Mirror of the host ToolEntry's expandable-content gate (fallback.tsx),
 * rebuilt from the same exported pure functions so the chevron only appears
 * when the delegated host body actually has something to show. */
function hasCardBody(
  view: ToolView,
  { hideCodeDiffs, isFileEdit, toolViewMode }: { hideCodeDiffs: boolean; isFileEdit: boolean; toolViewMode: string }
): boolean {
  const summaryOnly = hideCodeDiffs && isFileEdit && view.status !== 'error'
  const showInlineDiff = Boolean(view.inlineDiff) && !hideCodeDiffs
  const showPayload = toolViewMode === 'technical' && !(hideCodeDiffs && isFileEdit)

  if (summaryOnly) {
    return false
  }

  const detail = view.detail.trim()

  // The host splits error detail into summary/body chunks; for the
  // expandable decision "any error detail" is equivalent.
  const detailShown =
    (!view.inlineDiff || (hideCodeDiffs && view.status === 'error')) &&
    Boolean(
      view.stdout ||
      view.stderr ||
      ((view.status === 'error' || view.status === 'notice') && detail) ||
      (view.status !== 'error' &&
        detail &&
        !looksRedundant(view.title, detail) &&
        !looksRedundant(view.subtitle, detail))
    )

  return Boolean(
    view.imageUrl ||
    showInlineDiff ||
    detailShown ||
    view.searchHits?.length ||
    view.terminalCommand ||
    view.terminalExitCode !== undefined ||
    showPayload
  )
}

const statusBadge = (status: ToolStatus): ReactNode => {
  if (status === 'error') {
    return <Badge tone="rose">failed</Badge>
  }

  if (status === 'warning') {
    return <Badge tone="amber">warning</Badge>
  }

  return null
}

export const AroToolCard: FC<AroToolCardProps> = props => {
  const { t } = useI18n()
  const {
    args,
    completedAt,
    innerToolName,
    interrupted,
    isError,
    result,
    timestamp,
    toolCallId,
    toolName,
    toolResultMetadata
  } = props
  const messageId = useAuiState(s => s.message.id)
  const messageRunning = useAuiState(s => s.message.status?.type === 'running')
  const hideCodeDiffs = useStore($hideCodeDiffs)
  const toolViewMode = useStore($toolViewMode)

  // Same stable-part derivation the host row performs, so the view model and
  // disclosure id agree with ToolEntry across streaming re-renders.
  const stablePart = useMemo<ToolPart>(
    () => ({
      args,
      completedAt,
      innerToolName,
      interrupted,
      isError,
      result,
      timestamp,
      toolCallId,
      toolName,
      toolResultMetadata,
      type: 'tool-call'
    }),
    [
      args,
      completedAt,
      innerToolName,
      interrupted,
      isError,
      result,
      timestamp,
      toolCallId,
      toolName,
      toolResultMetadata
    ]
  )

  const inlineDiff = useMemo(() => inlineDiffFromResult(toolResultRecord(stablePart)), [stablePart])
  const isFileEdit = isFileEditTool(toolName)
  const isPending = messageRunning && result === undefined && completedAt === undefined

  // Presentation-only completion marker, exactly like the host row: a stopped
  // turn is not evidence that an unobserved tool succeeded.
  const view = useMemo(() => {
    const part =
      !isPending && result === undefined ? { ...stablePart, completedAt: stablePart.completedAt ?? 0 } : stablePart

    return buildToolView(part, inlineDiff)
  }, [inlineDiff, isPending, result, stablePart])

  const disclosureId = useMemo(() => toolEntryDisclosureId(messageId, stablePart), [messageId, stablePart])
  const dismissed = useStore(useMemo(() => $toolRowDismissed(disclosureId), [disclosureId]))
  const persistedOpen = useStore(useMemo(() => $toolDisclosureOpen(disclosureId), [disclosureId]))

  // Host row guards, replicated so the card chrome never outlives the row:
  // a completed file edit with no diff to review (a `write_file` create after
  // reload rehydrates diff-less) renders nothing, same as the host row.
  if (dismissed) {
    return null
  }

  if (isFileEdit && !isPending && view.status !== 'error' && !inlineDiff) {
    return null
  }

  const summaryOnly = hideCodeDiffs && isFileEdit && view.status !== 'error'
  // Work stays folded while the agent runs; the row header shows the file and +/- so the user opens it to review.
  const defaultOpen = view.status === 'error'
  const open = (persistedOpen ?? defaultOpen) && !summaryOnly
  const expandable = hasCardBody(view, { hideCodeDiffs, isFileEdit, toolViewMode })
  const canDismiss = !isPending

  const meta: AroToolMeta = ARO_TOOL_META[toolName] ?? {
    icon: TONE_FALLBACK[view.tone].icon,
    label: toolName,
    tone: TONE_FALLBACK[view.tone].tone
  }

  const Icon = meta.icon

  // The header target names WHAT was worked on, mirroring the prototype's
  // `step.target` (a path or command) — never the error text, which the
  // expanded body carries as its headline (and which would otherwise render
  // twice inside one card).
  const target =
    view.status === 'error'
      ? (isFileEdit ? fileEditPath(parseMaybeObject(args), toolResultRecord(stablePart)) : view.terminalCommand) || ''
      : (toolName === 'terminal' && view.terminalCommand) ||
        view.subtitle.trim() ||
        (toolName === 'read_file' ? firstStringField(parseMaybeObject(args), ['path', 'file', 'filepath']) : '')

  // Full-diff counts from the gateway when present; the inline preview is capped at 80 lines.
  const diffStats =
    isFileEdit && view.inlineDiff && !hideCodeDiffs
      ? (toolResultMetadata?.diff_stats ?? countDiffLineStats(view.inlineDiff))
      : null

  const badge = statusBadge(view.status)

  // A live verb already says the call is going; only a label without one spells it out.
  const labelNode = (
    <span className={cn('shrink-0 text-aro-sm font-medium text-aro-ink-2', isPending && 'shimmer')}>
      {(isPending && meta.live) || meta.label}{' '}
    </span>
  )

  const pendingNode = isPending && (
    <span className="ml-auto flex shrink-0 items-center gap-1.5 text-aro-xs text-aro-ink-3">
      <i aria-hidden="true" className="size-[5px] animate-aro-breathe rounded-full bg-aro-cyan" />
      {!meta.live && 'running'}
    </span>
  )

  const headerClass = 'flex w-full items-center gap-2 py-1 pl-2 pr-7 text-left'

  return (
    <div
      className="group/aro-tool animate-aro-rise relative min-w-0 max-w-full"
      data-aro-tool-card=""
      data-tool-name={toolName}
    >
      {/* Closed: a quiet one-line step. Open: the body sits in a panel. */}
      <div
        className={cn(
          'overflow-hidden rounded-panel border',
          open && expandable ? 'border-aro-line-soft bg-aro-well' : 'border-transparent'
        )}
      >
        {expandable ? (
          <button
            aria-expanded={open}
            className={cn(
              headerClass,
              'cursor-pointer rounded-panel transition-colors duration-(--aro-dur-fast) ease-(--aro-ease-standard) hover:bg-aro-hover/60 focus-visible:outline-none focus-visible:ring-1.5 focus-visible:ring-aro-iris focus-visible:ring-inset'
            )}
            onClick={() => setToolDisclosureOpen(disclosureId, !open)}
            type="button"
          >
            <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center text-aro-ink-4">
              <Icon size={13} />
            </span>
            {labelNode}
            {target && (
              <span className="min-w-0 flex-1 truncate text-aro-xs text-aro-ink-3" title={target}>
                {target}
              </span>
            )}
            {pendingNode}
            {!isPending && diffStats && (
              <span className="flex shrink-0 items-center gap-1 text-aro-xs tabular-nums">
                {diffStats.added > 0 && <span className="text-aro-mint">+{diffStats.added}</span>}
                {diffStats.removed > 0 && <span className="text-aro-rose">−{diffStats.removed}</span>}
              </span>
            )}
            {!isPending && !diffStats && view.durationLabel && (
              <span className="shrink-0 text-aro-2xs tabular-nums text-aro-ink-4">{view.durationLabel}</span>
            )}
            {badge}
            <IconChevronDown
              className={cn(
                'shrink-0 text-aro-ink-4 opacity-0 transition-[opacity,transform] duration-(--aro-dur-fast) ease-(--aro-ease-standard) group-hover/aro-tool:opacity-100',
                open && 'rotate-180 opacity-100'
              )}
              size={12}
            />
          </button>
        ) : (
          <div className={headerClass}>
            <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center text-aro-ink-4">
              <Icon size={13} />
            </span>
            {labelNode}
            {target && (
              <span className="min-w-0 flex-1 truncate text-aro-xs text-aro-ink-3" title={target}>
                {target}
              </span>
            )}
            {pendingNode}
            {!isPending && view.durationLabel && (
              <span className="ml-auto shrink-0 text-aro-2xs tabular-nums text-aro-ink-4">{view.durationLabel}</span>
            )}
            {badge}
          </div>
        )}
        {/* The host row stays the body engine: its disclosure header is
            visually retired (scoped display:none) while its expanded body —
            diffs, search hits, images, split streams — renders inside the
            card. The scoped variants also neutralise the aro indent + the
            host's own expanded-shell border, which the card now provides. */}
        <div
          className={cn(
            '[&_[data-tool-open]]:rounded-none [&_[data-tool-open]]:border-none',
            '[&_[data-tool-row]>div:first-child]:hidden',
            '[&_[data-tool-row]>div:nth-child(2)]:border-t [&_[data-tool-row]>div:nth-child(2)]:border-aro-line-soft',
            '[&_[data-conversation-scaffold]]:ml-0',
            '[&_[data-slot=tool-block]]:ml-0'
          )}
        >
          <FoldToolBodiesContext.Provider value={toolViewMode !== 'technical'}>
            <ToolFallback {...props} />
          </FoldToolBodiesContext.Provider>
        </div>
        {canDismiss && (
          <button
            /* Distinct label from the retired host header's dismiss (which is
               display:none'd by the scoped variant above but stays in the
               a11y tree in CSS-less environments); both write the same
               disclosure-store state. */
            aria-label={t.aroUi.dismissTool}
            className="absolute right-1 top-1 z-10 flex size-5 cursor-pointer items-center justify-center rounded-control text-aro-ink-4 opacity-0 transition-opacity group-hover/aro-tool:opacity-100 hover:bg-aro-hover hover:text-aro-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-aro-iris"
            onClick={event => {
              event.stopPropagation()
              dismissToolRow(disclosureId)
            }}
            type="button"
          >
            <IconX size={11} />
          </button>
        )}
      </div>
    </div>
  )
}
