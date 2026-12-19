import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { ModelPickerContent } from '@/app/shell/model-catalog-menu'
import { ModelMenuCloseContext } from '@/app/shell/model-menu-panel'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { GlyphSpinner } from '@/components/ui/glyph-spinner'
import { releaseTypingFocus } from '@/components/ui/keyboard-first'
import { useI18n } from '@/i18n'
import { modelDisplayParts } from '@/lib/model-status-label'
import { cn } from '@/lib/utils'
import { $desktopOnboarding, startManualOnboarding } from '@/store/onboarding'

import type { ChatBarState } from './types'

/**
 * The OLYQA model control — the prototype's `.model-control` trigger (live
 * model label + reasoning-effort chip) opening the OLYQA model
 * menu (`AroModelMenuPanel`, built by the surface that owns the gateway).
 * Every displayed value is live Hermes session state; the menu owns the
 * actions. When the gateway is closed the OLYQA control is not rendered — the
 * composer falls back to the plain pill pair (full picker dialog).
 */
export function AroModelControl({ disabled, model }: { disabled: boolean; model: ChatBarState['model'] }) {
  const view = useSessionView()
  // Prefer the chat-bar snapshot (already view-scoped by ChatView); fall back
  // to the live SessionView atoms so a mid-flight session.info still paints.
  const viewModel = useStore(view.$model)
  const currentModel = model.model || viewModel
  const [open, setOpen] = useState(false)
  const { t } = useI18n()
  // Before sign-in the gateway still reports its default model; don't show it as chosen.
  const modelReady = useStore($desktopOnboarding).configured !== false

  const pending = useStore(view.$reasoningEffortPending)
  const effort = useStore(view.$reasoningEffort)
  const levels = t.aroCompose.levels as Record<string, string>
  const effortLabel = modelReady && currentModel && model.supportsReasoning !== false ? levels[effort] : undefined

  // Closing the menu ends its claim on the keyboard (same contract as the
  // model/reasoning pills): Radix would otherwise restore focus to this
  // trigger and swallow the next keystroke.
  const setMenuOpen = (next: boolean) => {
    // Nothing to pick before sign-in: open the sign-in flow instead.
    if (next && !modelReady) {
      startManualOnboarding(null)

      return
    }

    setOpen(next)

    if (!next) {
      releaseTypingFocus()
    }
  }

  return (
    <DropdownMenu onOpenChange={setMenuOpen} open={open}>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={currentModel || 'Model'}
          className="aro-model-chip"
          data-aro-model-control=""
          data-aro-model-pill=""
          disabled={disabled}
          type="button"
          variant="ghost"
        >
          <span className="max-w-[160px] truncate">
            {!modelReady ? t.aroCompose.chooseModel : currentModel ? modelDisplayParts(currentModel).name : '…'}
          </span>
          {effortLabel ? <span className="aro-model-effort">{effortLabel}</span> : null}
          {pending ? <GlyphSpinner className="opacity-50" spinner="braille" /> : null}
          <svg
            aria-hidden="true"
            className={cn('aro-model-caret', open && 'rotate-180')}
            height="12"
            viewBox="0 0 12 12"
            width="12"
          >
            <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
          </svg>
        </Button>
      </DropdownMenuTrigger>
      <ModelPickerContent
        align="end"
        className="aro-pick-pop w-[min(340px,calc(100vw-16px))] max-w-[calc(100vw-16px)] p-0"
        side="bottom"
        sideOffset={6}
      >
        <ModelMenuCloseContext.Provider value={() => setMenuOpen(false)}>
          {model.aroMenu}
        </ModelMenuCloseContext.Provider>
      </ModelPickerContent>
    </DropdownMenu>
  )
}
