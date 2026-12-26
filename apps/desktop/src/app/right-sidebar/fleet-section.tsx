import { useStore } from '@nanostores/react'
import { useMemo, useState } from 'react'

import {
  IconCheck,
  IconChevronDown,
  IconTerminal,
  IconWarning
} from '@/aro/Icons'
import { Badge, Panel } from '@/aro/ui'
import { EmptyState } from '@/components/ui/empty-state'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { $activeSessionId, $selectedStoredSessionId } from '@/store/session'
import { $subagentsBySession, type SubagentProgress } from '@/store/subagents'

type FilterMode = 'all' | 'completed' | 'failed' | 'running'

export function FleetSection() {
  const { t } = useI18n()
  const activeSessionId = useStore($activeSessionId)
  const selectedStoredId = useStore($selectedStoredSessionId)
  const sessionId = activeSessionId || selectedStoredId

  const subagentsMap = useStore($subagentsBySession)

  const subagents = useMemo(() => {
    if (!sessionId) {
      return []
    }

    return subagentsMap[sessionId] ?? []
  }, [sessionId, subagentsMap])

  const [filter, setFilter] = useState<FilterMode>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const runningCount = useMemo(
    () => subagents.filter(s => s.status === 'running' || s.status === 'queued').length,
    [subagents]
  )

  const completedCount = useMemo(
    () => subagents.filter(s => s.status === 'completed').length,
    [subagents]
  )

  const failedCount = useMemo(
    () => subagents.filter(s => s.status === 'failed' || s.status === 'interrupted').length,
    [subagents]
  )

  const filteredSubagents = useMemo(() => {
    if (filter === 'running') {
      return subagents.filter(s => s.status === 'running' || s.status === 'queued')
    }

    if (filter === 'completed') {
      return subagents.filter(s => s.status === 'completed')
    }

    if (filter === 'failed') {
      return subagents.filter(s => s.status === 'failed' || s.status === 'interrupted')
    }

    return subagents
  }, [subagents, filter])

  if (subagents.length === 0) {
    return (
      <EmptyState
        className="h-full"
        description="When the agent delegates work to subagents or background workers, they will appear here live with execution progress and activity streams."
        icon="layers"
        title={t.aroPanels.noSubagents}
      />
    )
  }

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
      <Panel className="p-3">
        <div className="flex items-center justify-between">
          <span className="text-aro-sm font-semibold text-aro-ink">{t.aroPanels.fleetSubagents}</span>
          <div className="flex items-center gap-1.5">
            {runningCount > 0 && (
              <Badge className="text-aro-xs tabular-nums flex items-center gap-1" tone="mint">
                <span className="h-1.5 w-1.5 rounded-full bg-aro-mint animate-pulse" />
                {runningCount} running
              </Badge>
            )}
            <Badge className="text-aro-xs tabular-nums" tone="neutral">
              {subagents.length} total
            </Badge>
          </div>
        </div>
        <p className="mt-1 text-aro-sm text-aro-ink-3">
          Parallel agent workers and delegated tasks running under this session.
        </p>

        {/* Filter chips */}
        <div className="mt-3 flex items-center gap-1.5 border-t border-aro-line-soft/40 pt-2.5">
          <button
            className={cn(
              'rounded-control px-2 py-0.5 text-aro-xs tabular-nums font-medium transition-colors',
              filter === 'all'
                ? 'bg-aro-hover text-aro-ink'
                : 'text-aro-ink-3 hover:text-aro-ink hover:bg-aro-hover/50'
            )}
            onClick={() => setFilter('all')}
            type="button"
          >
            All ({subagents.length})
          </button>
          <button
            className={cn(
              'rounded-control px-2 py-0.5 text-aro-xs tabular-nums font-medium transition-colors',
              filter === 'running'
                ? 'bg-aro-mint-tint text-aro-mint-fg'
                : 'text-aro-ink-3 hover:text-aro-mint hover:bg-aro-hover/50'
            )}
            onClick={() => setFilter('running')}
            type="button"
          >
            Running ({runningCount})
          </button>
          <button
            className={cn(
              'rounded-control px-2 py-0.5 text-aro-xs tabular-nums font-medium transition-colors',
              filter === 'completed'
                ? 'bg-aro-hover text-aro-ink'
                : 'text-aro-ink-3 hover:text-aro-ink hover:bg-aro-hover/50'
            )}
            onClick={() => setFilter('completed')}
            type="button"
          >
            Done ({completedCount})
          </button>
          {failedCount > 0 && (
            <button
              className={cn(
                'rounded-control px-2 py-0.5 text-aro-xs tabular-nums font-medium text-aro-rose transition-colors',
                filter === 'failed' ? 'bg-aro-hover' : 'hover:bg-aro-hover/50'
              )}
              onClick={() => setFilter('failed')}
              type="button"
            >
              Failed ({failedCount})
            </button>
          )}
        </div>
      </Panel>

      {/* Subagent Card List */}
      <div className="space-y-2">
        {filteredSubagents.length === 0 && (
          <p className="py-4 text-center text-aro-sm text-aro-ink-4">{t.composer.lookupNoMatches}</p>
        )}
        {filteredSubagents.map((agent: SubagentProgress) => {
          const isRunning = agent.status === 'running' || agent.status === 'queued'
          const isDone = agent.status === 'completed'
          const isFailed = agent.status === 'failed' || agent.status === 'interrupted'
          const isOpen = expandedId === agent.id

          return (
            <div
              className={cn(
                'overflow-hidden rounded-control border transition-colors duration-aro-mid',
                isOpen
                  ? 'border-aro-line-strong bg-aro-raise shadow-aro-e1'
                  : 'border-aro-line-soft bg-aro-raise/50 hover:border-aro-line hover:bg-aro-raise/80',
                isRunning && 'border-aro-mint/35 bg-aro-mint-tint/5'
              )}
              key={agent.id}
            >
              <button
                className="flex w-full cursor-pointer items-start gap-2.5 p-3 text-left"
                onClick={() => setExpandedId(isOpen ? null : agent.id)}
                type="button"
              >
                {/* Status Indicator */}
                <span className="mt-0.5 shrink-0">
                  {isRunning ? (
                    <span className="relative flex h-3 w-3">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-aro-mint opacity-75" />
                      <span className="relative inline-flex h-3 w-3 rounded-full bg-aro-mint" />
                    </span>
                  ) : isDone ? (
                    <span className="flex size-4 items-center justify-center rounded-full bg-aro-mint-tint text-aro-mint-fg">
                      <IconCheck size={10} />
                    </span>
                  ) : (
                    <span className="flex size-4 items-center justify-center rounded-full bg-aro-rose-tint text-aro-rose-fg">
                      <IconWarning size={10} />
                    </span>
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-aro-sm text-aro-ink">
                      {agent.goal || `Subagent ${agent.id.slice(0, 8)}`}
                    </span>
                    <IconChevronDown
                      className={cn(
                        'shrink-0 text-aro-ink-4 transition-transform duration-aro-slow',
                        isOpen && '-rotate-180'
                      )}
                      size={13}
                    />
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-aro-xs text-aro-ink-3">
                    {agent.model && (
                      <span className="rounded-control bg-aro-hover px-1 py-0.2 text-aro-xs text-aro-ink-2">
                        {agent.model}
                      </span>
                    )}
                    {agent.currentTool && isRunning && (
                      <span className="text-aro-cyan flex items-center gap-1 text-aro-xs">
                        <IconTerminal size={10} />
                        {agent.currentTool}
                      </span>
                    )}
                    {agent.durationSeconds !== undefined && agent.durationSeconds > 0 && (
                      <span className="text-aro-xs tabular-nums text-aro-ink-4">
                        {agent.durationSeconds}s
                      </span>
                    )}
                  </div>
                </div>
              </button>

              {/* Expanded details */}
              {isOpen && (
                <div className="border-t border-aro-line-soft/50 bg-aro-sunken/40 px-3 py-2.5 text-aro-sm space-y-2">
                  {agent.summary && (
                    <div>
                      <div className="text-aro-xs font-medium text-aro-ink-4 mb-0.5">
                        Summary
                      </div>
                      <p className="text-aro-ink-2 leading-relaxed text-aro-sm">
                        {agent.summary}
                      </p>
                    </div>
                  )}

                  {agent.filesWritten && agent.filesWritten.length > 0 && (
                    <div>
                      <div className="text-aro-xs font-medium text-aro-ink-4 mb-0.5">
                        Files Modified ({agent.filesWritten.length})
                      </div>
                      <div className="space-y-0.5">
                        {agent.filesWritten.map(f => (
                          <div className="text-aro-xs text-aro-mint truncate" key={f}>
                            + {f}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {agent.stream && agent.stream.length > 0 && (
                    <div>
                      <div className="text-aro-xs font-medium text-aro-ink-4 mb-1">
                        Recent Activity Stream
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1 rounded-control bg-aro-sunken p-2 font-aro-mono text-aro-xs">
                        {agent.stream.slice(-6).map((item, idx) => (
                          <div
                            className={cn(
                              'leading-snug truncate',
                              item.isError ? 'text-aro-rose' : 'text-aro-ink-3'
                            )}
                            key={idx}
                          >
                            <span className="text-aro-ink-4 mr-1">[{item.kind}]</span>
                            {item.text}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
