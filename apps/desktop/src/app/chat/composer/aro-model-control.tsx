import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { useSessionView } from '@/app/chat/session-view'
import { effortIndex } from '@/app/shell/aro-model-menu-panel'
import { ModelPickerContent } from '@/app/shell/model-catalog-menu'
import { ModelMenuCloseContext } from '@/app/shell/model-menu-panel'
import { IconChevronDown } from '@/aro/Icons'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { GlyphSpinner } from '@/components/ui/glyph-spinner'
import { releaseTypingFocus } from '@/components/ui/keyboard-first'
import { providerDisplayName } from '@/lib/model-status-label'
import { reasoningEffortLabel } from '@/lib/reasoning-effort'
import { cn } from '@/lib/utils'

import type { ChatBarState } from './types'

/**
 * The Aro model control — the prototype's `.model-control` trigger (live
 * model label + reasoning-effort chip) opening the Aro model
 * menu (`AroModelMenuPanel`, built by the surface that owns the gateway).
 * Every displayed value is live Hermes session state; the menu owns the
 * actions. When the gateway is closed the Aro control is not rendered — the
 * composer falls back to the plain pill pair (full picker dialog).
 */
export function AroModelControl({ disabled, model }: { disabled: boolean; model: ChatBarState['model'] }) {
  const view = useSessionView()
  // Prefer the chat-bar snapshot (already view-scoped by ChatView); fall back
  // to the live SessionView atoms so a mid-flight session.info still paints.
  const viewModel = useStore(view.$model)
  const currentModel = model.model || viewModel
  const reasoningEffort = useStore(view.$reasoningEffort)
  const reasoningEffortWire = useStore(view.$reasoningEffortWire)
  const pending = useStore(view.$reasoningEffortPending)
  const [open, setOpen] = useState(false)

  const effortLabel = reasoningEffortLabel(reasoningEffort || '', reasoningEffortWire)
  const provider = useStore(view.$provider) || model.provider

  const monogram = (
    providerDisplayName(provider || '')
      .trim()
      .charAt(0) || 'A'
  ).toUpperCase()

  // Closing the menu ends its claim on the keyboard (same contract as the
  // model/reasoning pills): Radix would otherwise restore focus to this
  // trigger and swallow the next keystroke.
  const setMenuOpen = (next: boolean) => {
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
          className="aro-engine-chip"
          data-aro-model-control=""
          data-aro-model-pill=""
          disabled={disabled}
          type="button"
          variant="ghost"
        >
          <span aria-hidden className="aro-engine-monogram">
            {monogram}
          </span>
          <span className="max-w-[130px] truncate">{currentModel || '…'}</span>
          {pending ? (
            <GlyphSpinner className="opacity-50" spinner="braille" />
          ) : effortLabel ? (
            // Effort as a five-tick meter; the level name stays for screen readers.
            <span className="model-effort" data-aro-reasoning-pill="" data-level={reasoningEffort} title={effortLabel}>
              <span aria-hidden className="aro-effort-meter">
                {[0, 1, 2, 3, 4].map(i => (
                  <i data-on={i <= effortIndex(reasoningEffort || '') ? '' : undefined} key={i} />
                ))}
              </span>
              <span className="sr-only">{effortLabel}</span>
            </span>
          ) : null}
          <IconChevronDown
            className={cn(
              'size-[11px] shrink-0 text-aro-ink-4 transition-transform duration-aro-slow',
              open && 'rotate-180'
            )}
            size={11}
          />
        </Button>
      </DropdownMenuTrigger>
      <ModelPickerContent
        align="end"
        className="w-[min(330px,calc(100vw-16px))] max-w-[calc(100vw-16px)] p-0"
        side="top"
        sideOffset={8}
      >
        <ModelMenuCloseContext.Provider value={() => setMenuOpen(false)}>
          {model.aroMenu}
        </ModelMenuCloseContext.Provider>
      </ModelPickerContent>
    </DropdownMenu>
  )
}

