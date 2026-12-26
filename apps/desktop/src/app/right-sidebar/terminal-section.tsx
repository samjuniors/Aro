import { useStore } from '@nanostores/react'
import { Robot } from '@phosphor-icons/react'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs'
import { useEffect } from 'react'

import { IconPlus, IconTerminal, IconTrash, IconX } from '@/aro/Icons'
import { Button } from '@/aro/ui'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { isMetaClose, middleClickHandlers } from '@/lib/middle-click'
import { cn } from '@/lib/utils'

import { clearActiveTerminal } from './terminal/buffer'
import { TerminalSlot } from './terminal/persistent'
import {
  $activeTerminal,
  $activeTerminalId,
  $terminals,
  closeTerminal,
  createTerminal,
  ensureTerminal,
  selectTerminal
} from './terminal/terminals'

function folderName(path: string | undefined): string {
  if (!path) {
    return ''
  }

  return (
    path
      .split(/[\\/]+/)
      .filter(Boolean)
      .pop() ?? path
  )
}

export function TerminalSection() {
  const { t } = useI18n()
  const terminals = useStore($terminals)
  const activeId = useStore($activeTerminalId)
  const activeTerminal = useStore($activeTerminal)

  // Ensure at least one live shell exists when entering the sidebar Terminal
  // tab — without flipping `$terminalTakeover`, which would pop open a
  // duplicate bottom terminal pane and steal the slot.
  useEffect(() => {
    ensureTerminal()
  }, [])

  const activeCwd = activeTerminal?.restoreCwd || activeTerminal?.cwd || ''
  const cwdLabel = folderName(activeCwd)

  return (
    <Tabs
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-(--ui-terminal-surface-background)"
      onValueChange={value => {
        if (value) {
          selectTerminal(value)
        }
      }}
      value={activeId}
    >
      {/* One shell needs no second tab row, like Claude; the row appears once there is a choice. */}
      {terminals.length > 1 && (
        <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-aro-line-soft bg-aro-sunken/70 px-2">
          <TabsList
            aria-label={t.rightSidebar.terminalsAria}
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {terminals.map((term, index) => {
              const isActive = term.id === activeId

              const title = terminals.some(other => other.id !== term.id && other.title === term.title)
                ? `${term.title} (${index + 1})`
                : term.title

              return (
                <div
                  className={cn(
                    'group/term-tab flex h-7 max-w-[148px] shrink-0 items-center gap-1 rounded-control border pl-2 pr-1 text-aro-xs transition-colors',
                    isActive
                      ? 'border-aro-line bg-aro-raise font-medium text-aro-ink'
                      : 'border-transparent text-aro-ink-3 hover:bg-aro-hover/70 hover:text-aro-ink-2'
                  )}
                  key={term.id}
                >
                  <TabsTab
                    className="flex min-h-6 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-control text-left outline-none focus-visible:aro-ring-focus"
                    {...middleClickHandlers(() => closeTerminal(term.id))}
                    onClick={event => {
                      if (isMetaClose(event)) {
                        event.preventDefault()
                        closeTerminal(term.id)
                      }
                    }}
                    type="button"
                    value={term.id}
                  >
                    {term.kind === 'agent' ? (
                      <Robot className="shrink-0 text-aro-ink-3" size={13} />
                    ) : (
                      <IconTerminal
                        className={cn('shrink-0', isActive ? 'text-aro-cyan' : 'text-aro-ink-4')}
                        size={11}
                      />
                    )}
                    <span className="truncate">{title}</span>
                  </TabsTab>
                  <button
                    aria-label={`Close ${title}`}
                    className={cn(
                      'flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink focus-visible:aro-ring-focus',
                      !isActive && 'opacity-0 group-hover/term-tab:opacity-100 focus-visible:opacity-100'
                    )}
                    onClick={event => {
                      event.stopPropagation()
                      closeTerminal(term.id)
                    }}
                    type="button"
                  >
                    <IconX size={9} />
                  </button>
                </div>
              )
            })}
          </TabsList>

          <div className="flex shrink-0 items-center gap-1">
            {cwdLabel && (
              <span className="hidden max-w-[112px] truncate text-aro-xs text-aro-ink-4 sm:inline" title={activeCwd}>
                {cwdLabel}
              </span>
            )}
            <Tip label={t.rightSidebar.terminalNew} side="bottom">
              <button
                aria-label={t.rightSidebar.terminalNew}
                className="flex size-6 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink focus-visible:aro-ring-focus"
                onClick={() => createTerminal()}
                type="button"
              >
                <IconPlus size={12} />
              </button>
            </Tip>
            <Tip label={t.aroPanels.clearTerminal} side="bottom">
              <button
                aria-label={t.aroPanels.clearTerminal}
                className="flex size-6 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink focus-visible:aro-ring-focus disabled:pointer-events-none disabled:opacity-40"
                disabled={terminals.length === 0}
                onClick={() => clearActiveTerminal()}
                type="button"
              >
                <IconTrash size={11} />
              </button>
            </Tip>
          </div>
        </div>
      )}

      {activeId ? (
        <TabsPanel
          className="relative min-h-0 flex-1 overflow-hidden bg-(--ui-terminal-surface-background) focus-visible:aro-ring-focus"
          value={activeId}
        >
          <TerminalSlot activate className="absolute inset-0 h-full w-full" />
        </TabsPanel>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 px-6 text-center">
          <div className="flex size-9 items-center justify-center rounded-panel border border-aro-line-soft bg-aro-raise text-aro-ink-3">
            <IconTerminal size={16} />
          </div>
          <div className="space-y-0.5">
            <p className="text-aro-sm font-medium text-aro-ink">{t.aroPanels.noTerminal}</p>
            <p className="text-aro-xs text-aro-ink-3">{t.aroPanels.noTerminalHint}</p>
          </div>
          <Button icon={IconPlus} onClick={() => createTerminal()} size="xs" variant="secondary">
            {t.rightSidebar.terminalNew}
          </Button>
        </div>
      )}
    </Tabs>
  )
}
