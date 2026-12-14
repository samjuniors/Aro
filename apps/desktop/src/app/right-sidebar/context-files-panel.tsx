import { compactNumber } from '@hermes/shared'

import { IconFile } from '@/aro/Icons'
import { Badge, Panel, type Tone, toneDot } from '@/aro/ui'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import type { ContextFileSource } from '@/types/hermes'

const STATUS_TONE: Record<string, Tone> = {
  loaded: 'mint',
  truncated: 'amber',
  flagged: 'amber',
  blocked: 'rose',
  unreadable: 'rose'
}

/** The backend's per-file instruction manifest (`session.context_breakdown` → `context_files`,
 *  built by `agent/context_file_sources.py`): which AGENTS.md / CLAUDE.md / SOUL.md the session
 *  loaded and, for the rest, why not. Read-only; the status is the backend's, never re-derived. */
export function ContextFilesPanel({ files }: { files: readonly ContextFileSource[] }) {
  const { t } = useI18n()
  const copy = t.aroUi.instructionFiles
  const loaded = files.filter(f => f.loaded).length

  return (
    <Panel data-slot="context-files-panel">
      <div className="flex items-center justify-between border-b border-aro-line-soft px-2.5 py-2">
        <span className="flex items-center gap-1.5 font-aro-mono text-aro-xs font-semibold tracking-[.14em] text-aro-ink-4 uppercase">
          <IconFile size={10} /> {copy.title}
        </span>
        {files.length > 0 && (
          <Badge className="text-aro-xs tabular-nums" mono tone={loaded > 0 ? 'mint' : 'neutral'}>
            {copy.loadedCount(loaded, files.length)}
          </Badge>
        )}
      </div>
      <div className="p-2">
        {files.length === 0 ? (
          <p className="py-1 text-aro-xs text-aro-ink-4">{copy.empty}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {files.map(file => {
              const note = copy.status[file.status as keyof typeof copy.status]

              return (
                <li className="flex flex-col gap-0.5" data-status={file.status} key={file.path} title={file.path}>
                  <span className="flex items-center gap-1.5">
                    <i className={cn('size-[5px] shrink-0 rounded-full', toneDot[STATUS_TONE[file.status] ?? 'neutral'])} />
                    <span className={cn('truncate font-aro-mono text-aro-xs', file.loaded ? 'text-aro-ink-2' : 'text-aro-ink-4')}>
                      {file.label}
                    </span>
                    {file.loaded && (
                      <span className="ml-auto shrink-0 font-aro-mono text-aro-xs tabular-nums text-aro-ink-4">
                        ~{compactNumber(file.est_tokens)}
                      </span>
                    )}
                  </span>
                  {note && <span className="pl-[11px] text-aro-xs text-aro-ink-4">{note}</span>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Panel>
  )
}
