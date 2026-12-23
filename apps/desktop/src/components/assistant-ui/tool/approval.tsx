'use client'

import { useAuiState } from '@assistant-ui/react'
import { useStore } from '@nanostores/react'
import { AnimatePresence, motion } from 'motion/react'
import { createContext, type FC, useCallback, useContext, useMemo, useRef, useState } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { IconChevronDown as AroChevronDown, IconCheck } from '@/aro/Icons'
import { Button as AroButton } from '@/aro/ui'
import { SCAFFOLD_LABEL_CLASS, ScaffoldRow } from '@/components/chat/scaffold-row'
import { CardStack, type CardStackAction } from '@/components/ui/card-stack'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'
import { Loader2 } from '@/lib/icons'
import { releaseApprovalKey } from '@/lib/keybinds/approval-keys'
import { useMotionReduced } from '@/lib/use-motion-reduced'
import { cn } from '@/lib/utils'
import { $gateway } from '@/store/gateway'
import { reconnectAction } from '@/store/gateway-reconnect'
import { notifyError } from '@/store/notifications'
import {
  answerApproval,
  type ApprovalRequest,
  clearApprovalRequest,
  replayPendingApproval,
  sessionApprovalRequests,
  sessionApprovalStackSize
} from '@/store/prompts'
import { $showToolActivity } from '@/store/tool-activity'
import { setToolDisclosureOpen } from '@/store/tool-view'

import { isApprovalActivity } from './approval-activity'
import { toolEntryDisclosureId } from './fallback-model/targets'
import { isToolCallPart, summarizeToolRun } from './run-summary'

type ApprovalChoice = 'once' | 'session' | 'always' | 'deny'
export const ApprovalPlacementContext = createContext<'inline' | 'floating'>('inline')

// One transcript-owned host for the session. Execution rows never mount,
// register or re-home this queue, including the first delayed tool.start.
export const PendingApprovalStack: FC = () => {
  const { t } = useI18n()
  const placement = useContext(ApprovalPlacementContext)
  const sessionId = useStore(useSessionView().$runtimeId)
  const requests = useStore(useMemo(() => sessionApprovalRequests(sessionId), [sessionId]))
  const total = useStore(useMemo(() => sessionApprovalStackSize(sessionId), [sessionId]))
  const reduced = useMotionReduced()

  return (
    <motion.section
      animate={{ paddingBlock: requests.length ? 8 : 0 }}
      aria-label={t.assistant.approval.jumpToApproval}
      className={cn(
        'min-w-0',
        placement === 'floating' ? 'sticky bottom-4 z-10 mt-auto w-full max-w-xl self-center' : 'w-full max-w-xl'
      )}
      data-approval-placement={placement}
      data-approval-stack=""
      data-session-id={sessionId ?? undefined}
      data-slot="tool-approval-stack"
      initial={false}
      transition={reduced || requests.length ? { duration: 0 } : { duration: 0.22, ease: 'easeInOut' }}
    >
      <ApprovalActivity floating={placement === 'floating'} visible={requests.length > 0} />
      <ApprovalQueue floating={placement === 'floating'} requests={requests} total={total} />
    </motion.section>
  )
}

function ApprovalActivity({ floating, visible }: { floating: boolean; visible: boolean }) {
  const { t } = useI18n()
  const reduced = useMotionReduced()
  const showToolActivity = useStore($showToolActivity)

  const summary = useAuiState(state => {
    if (!visible) {
      return ''
    }

    const start = state.thread.messages.findLastIndex(message => message.role === 'user')

    const tools = state.thread.messages
      .slice(start + 1)
      .filter(message => message.role === 'assistant')
      .flatMap(message => message.content.filter(isToolCallPart).filter(isApprovalActivity))

    return tools.length
      ? summarizeToolRun(
          tools,
          tools.some(tool => tool.result === undefined)
        )
      : ''
  })

  const disclosureIds = useAuiState(state => {
    if (!visible) {
      return ''
    }

    const start = state.thread.messages.findLastIndex(message => message.role === 'user')

    return state.thread.messages
      .slice(start + 1)
      .filter(message => message.role === 'assistant')
      .flatMap(message =>
        message.content
          .filter(isToolCallPart)
          .filter(isApprovalActivity)
          .map(tool => toolEntryDisclosureId(message.id, tool))
      )
      .join('\n')
  })

  // The pending approval stays. The run summary beside it is tool feed and
  // follows display.tool_progress alongside the other process rows.
  if (!showToolActivity) {
    return null
  }

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          animate={{ height: 'auto', opacity: 1 }}
          className="overflow-hidden"
          exit={{ height: 0, opacity: 0 }}
          // Enter instantly: the approval controls sit below this row, so a growing
          // row would shove them while the user reaches for them (DESIGN.md 14.1).
          initial={{ height: 'auto', opacity: 1 }}
          key="activity"
          transition={{ duration: reduced ? 0 : 0.22, ease: 'easeInOut' }}
        >
          <div
            className={cn('mb-1 min-w-0', floating && 'rounded-control bg-(--ui-chat-surface-background)')}
            data-approval-activity=""
            data-glass-opaque={floating ? '' : undefined}
            data-tool-summary=""
          >
            <ScaffoldRow
              onToggle={
                disclosureIds
                  ? () => {
                      for (const id of disclosureIds.split('\n')) {
                        setToolDisclosureOpen(id, true)
                      }
                    }
                  : undefined
              }
              open={false}
            >
              <span className={cn(SCAFFOLD_LABEL_CLASS, 'truncate')}>
                {summary || t.assistant.approval.jumpToApproval}
              </span>
            </ScaffoldRow>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

async function sendApproval(request: ApprovalRequest, choice: ApprovalChoice) {
  const gateway = $gateway.get()

  if (!gateway) {
    throw new Error('Gateway disconnected')
  }

  if (
    !sessionApprovalRequests(request.sessionId)
      .get()
      .some(item => item.requestId === request.requestId)
  ) {
    return
  }

  await answerApproval(gateway, request, choice)
  triggerHaptic(choice === 'deny' ? 'cancel' : 'submit')
  clearApprovalRequest(request.sessionId, request.requestId)
  void replayPendingApproval(gateway, request.sessionId).catch(() => undefined)
}

export function ApprovalQueue({
  requests,
  total,
  floating = false
}: {
  requests: ApprovalRequest[]
  total: number
  floating?: boolean
}) {
  const { t } = useI18n()

  return (
    <CardStack
      getKey={request => request.requestId ?? 'legacy'}
      items={requests}
      onSwipe={(request, _side, action) => {
        void action
          .depart(() => sendApproval(request, 'deny'))
          .catch(error => {
            releaseApprovalKey()
            notifyError(error, t.assistant.approval.sendFailed)
          })
      }}
      // rev3 prototype: an amber outline all round marks "needs you".
      surfaceClassName={cn(
        'rounded-panel border border-aro-amber/45 bg-aro-raise overflow-hidden',
        floating ? 'shadow-aro-e3' : 'shadow-aro-e2'
      )}
      swipeDirections={['left']}
    >
      {(request, action) => (
        <ApprovalCard
          position={total - requests.length + requests.indexOf(request) + 1}
          request={request}
          stack={action}
          total={total}
        />
      )}
    </CardStack>
  )
}

interface ApprovalCardProps {
  request: ApprovalRequest
  total: number
  position: number
  stack: CardStackAction
}

const ApprovalCard: FC<ApprovalCardProps> = ({ request, total, position, stack }) => {
  const { t } = useI18n()
  const copy = t.assistant.approval
  const gateway = useStore($gateway)
  const [submitting, setSubmitting] = useState<ApprovalChoice | null>(null)
  const submittingRef = useRef(false)
  // "Always allow" persists the pattern to ~/.aro/config.yaml permanently, so
  // it goes through a confirm step rather than firing straight from the menu.
  const [confirmAlways, setConfirmAlways] = useState(false)

  const present = stack.active
  const busy = submitting !== null || !present || stack.busy
  // Answering with the pointer moves focus onto the card, and the card then
  // unmounts, which parks focus on <body> — where type-to-focus routes the next
  // keystrokes into the chat composer. For a computer_use flow the agent may
  // have just aimed its input at another pane (terminal, preview), so the
  // approval hands focus back to whatever held it before the press (#113839).
  const focusOrigin = useRef<HTMLElement | null>(null)
  const cardRef = useRef<HTMLElement | null>(null)

  const rememberFocusOrigin = useCallback(() => {
    const active = document.activeElement

    if (active instanceof HTMLElement && active !== document.body && !cardRef.current?.contains(active)) {
      focusOrigin.current = active
    }
  }, [])

  const restoreFocusOrigin = useCallback(() => {
    const origin = focusOrigin.current
    const active = document.activeElement

    focusOrigin.current = null

    // Only when the answer itself is what stranded focus — never steal from a
    // surface the user moved to while the reply was in flight.
    if (origin?.isConnected && (!active || active === document.body || cardRef.current?.contains(active))) {
      origin.focus({ preventScroll: true })
    }
  }, [])

  // false when the backend won't honor a permanent allow (tirith warning) → hide "Always allow".
  const allowPermanent = request.allowPermanent !== false
  const choices = request.choices ?? (request.smartDenied ? ['once', 'deny'] : undefined)
  const allowSession = choices ? choices.includes('session') : true
  const allowAlways = choices ? choices.includes('always') : allowPermanent
  const hasMoreOptions = allowSession || allowAlways
  const hasCommand = request.command.trim().length > 0
  // A plugin `approve` rule escalates through the same gate with a synthetic
  // display target (`<tool> (plugin approval rule)`) while the real command /
  // change lives in `description` — the user approves a label they cannot act
  // on otherwise. Show the description whenever the command is missing or one
  // of these synthetic labels; a real command keeps rendering as the command.
  const SYNTHETIC_COMMAND_RE = /^<[^>]+> \(/

  const showsDescription = !hasCommand || SYNTHETIC_COMMAND_RE.test(request.command.trim())

  const details = showsDescription ? request.description.trim() : request.command.trim()
  // A file-edit approval (approvals.mode: manual) carries a unified diff or a V4A patch.
  const isDiff = /^(--- a\/|\*\*\* Begin Patch)/.test(details)

  const respond = useCallback(
    async (choice: ApprovalChoice) => {
      const pending = sessionApprovalRequests(request.sessionId).get()

      if (submittingRef.current || !pending.some(item => item.requestId === request.requestId)) {
        return
      }

      if (!gateway) {
        notifyError(new Error(copy.gatewayDisconnected), copy.sendFailed, { action: reconnectAction() })

        return
      }

      submittingRef.current = true
      setSubmitting(choice)

      try {
        await stack.depart(() => sendApproval(request, choice))
        restoreFocusOrigin()
      } catch (error) {
        releaseApprovalKey()
        notifyError(error, copy.sendFailed)
        submittingRef.current = false
        setSubmitting(null)
      }
    },
    [copy.gatewayDisconnected, copy.sendFailed, gateway, request, restoreFocusOrigin, stack]
  )

  return (
    <article
      aria-hidden={!present || undefined}
      className="min-w-0"
      data-request-id={request.requestId}
      data-slot="tool-approval-card"
      inert={!present}
      onPointerDownCapture={rememberFocusOrigin}
      ref={cardRef}
    >
      <div className="flex items-center gap-2 px-3.5 pt-3 text-aro-sm" data-slot="tool-approval-title">
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-aro-amber" />
        <span className="font-semibold text-aro-amber-fg">
          {request.smartDenied
            ? copy.smartDenied
            : isDiff
              ? copy.wantsToEdit
              : showsDescription
                ? copy.wantsApproval
                : copy.wantsToRun}
        </span>
        {total > 1 && (
          <span className="ml-auto text-aro-xs tabular-nums text-aro-ink-4">
            {position} / {total}
          </span>
        )}
      </div>
      {details.length > 0 && (
        <pre
          className={cn(
            'aro-scroll-thin m-2.5 overflow-auto whitespace-pre-wrap break-words rounded-control border border-aro-line-soft bg-aro-code px-2.5 py-2 font-aro-mono text-aro-sm leading-relaxed text-aro-ink-2',
            isDiff ? 'max-h-80' : 'max-h-40'
          )}
          data-slot={isDiff ? 'tool-approval-diff' : undefined}
        >
          {isDiff
            ? details.split('\n').map((line, i) => (
                <span className={cn('block', diffLineTone(line))} key={i}>
                  {line || ' '}
                </span>
              ))
            : details}
        </pre>
      )}
      {!showsDescription && request.description.trim() && request.description.trim() !== details && (
        <p className="px-3.5 pb-1 text-aro-sm text-aro-ink-3">{request.description.trim()}</p>
      )}
      <div
        className="flex flex-row-reverse items-center justify-end gap-1.5 px-3 pb-3 pt-1.5"
        data-slot="tool-approval-actions"
      >
        {/* rev3 prototype reads left to right Allow once / Always allow / Deny;
            DOM order stays Deny-first (row-reversed) so tab order is unchanged. The 4-choice wire semantics (once / session
            / always / deny), the confirm-dialog gate on "always", and the
            data-approval-* hooks for the Enter-drain keybind are unchanged. */}
        <AroButton data-approval-deny="" disabled={busy} onClick={() => void respond('deny')} size="sm" variant="ghost">
          {submitting === 'deny' ? <Loader2 className="size-3 animate-spin" /> : copy.reject}
        </AroButton>
        {hasMoreOptions && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <AroButton
                aria-label={copy.moreOptions}
                disabled={busy}
                iconRight={AroChevronDown}
                size="sm"
                variant="outline"
              >
                {copy.alwaysAllowMenu}
              </AroButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              {allowSession && (
                <DropdownMenuItem onSelect={() => void respond('session')}>{copy.allowSession}</DropdownMenuItem>
              )}
              {allowAlways && (
                <DropdownMenuItem
                  onSelect={() => {
                    // Defer one tick so the menu fully unmounts before the dialog
                    // mounts — otherwise Radix's focus-return races the dialog and
                    // dismisses it via onInteractOutside.
                    setTimeout(() => setConfirmAlways(true), 0)
                  }}
                >
                  {copy.alwaysAllowMenu}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => void respond('deny')} variant="destructive">
                {copy.reject}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <AroButton
          data-approval-run=""
          disabled={busy}
          icon={IconCheck}
          onClick={() => void respond('once')}
          size="sm"
          variant="primary"
        >
          {submitting === 'once' ? <Loader2 className="size-3 animate-spin" /> : copy.run}
          <span className="opacity-60">↵</span>
        </AroButton>
      </div>

      <Dialog onOpenChange={setConfirmAlways} open={confirmAlways}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{copy.alwaysTitle}</DialogTitle>
            <DialogDescription>{copy.alwaysDescription(request.description)}</DialogDescription>
          </DialogHeader>

          {request.command.trim() && (
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-control border border-(--ui-stroke-tertiary) bg-(--ui-chat-surface-background) px-2.5 py-1.5 font-mono text-xs leading-snug text-foreground">
              {request.command.trim()}
            </pre>
          )}

          <DialogFooter>
            <AroButton onClick={() => setConfirmAlways(false)} size="sm" variant="ghost">
              {t.common.cancel}
            </AroButton>
            <AroButton
              onClick={() => {
                setConfirmAlways(false)
                void respond('always')
              }}
              size="sm"
              variant="danger"
            >
              {copy.alwaysAllow}
            </AroButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  )
}

function diffLineTone(line: string): string | undefined {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('***')) {
    return 'text-aro-ink-3'
  }

  if (line.startsWith('+')) {
    return 'bg-aro-mint-tint text-aro-mint-fg'
  }

  if (line.startsWith('-')) {
    return 'bg-aro-rose-tint text-aro-rose-fg'
  }

  return line.startsWith('@@') ? 'text-aro-cyan-fg' : undefined
}
