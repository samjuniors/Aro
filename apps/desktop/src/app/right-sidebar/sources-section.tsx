import { useStore } from '@nanostores/react'
import { useMemo } from 'react'
import { Link, useInRouterContext } from 'react-router'

import { summarySources } from '@/app/chat/pinned-summary-data'
import { useSessionView } from '@/app/chat/session-view'
import { Codicon } from '@/components/ui/codicon'
import { OverflowTip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'

interface SourcesSectionProps {
  onActivateFile: (path: string) => void
}

const SOURCE_ICONS: Record<string, string> = {
  file: 'file',
  folder: 'folder',
  image: 'file-media',
  url: 'link'
}

export function SourcesSection({ onActivateFile }: SourcesSectionProps) {
  const view = useSessionView()
  const { t } = useI18n()
  const inRouter = useInRouterContext()
  const messages = useStore(view.$messages)
  const sources = useMemo(() => summarySources(messages), [messages])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
      {sources.length === 0 && <p className="px-2 py-1 text-aro-md text-aro-ink-3">{t.aroUi.noSources}</p>}
      {sources.map(source => {
        const label = (
          <>
            <Codicon name={SOURCE_ICONS[source.kind] ?? 'file'} />
            <OverflowTip label={source.label}>
              <span className="min-w-0 truncate">{source.label}</span>
            </OverflowTip>
          </>
        )

        return source.path.startsWith('data:') ? (
          <div className="flex min-h-8 items-center gap-2 px-2 text-aro-md" key={source.id}>
            {label}
          </div>
        ) : (
          <button
            className="flex min-h-8 min-w-0 items-center gap-2 rounded-control px-2 text-start text-aro-md transition-colors hover:bg-aro-hover"
            key={source.id}
            onClick={() => onActivateFile(source.path)}
            type="button"
          >
            {label}
          </button>
        )
      })}
      {inRouter && (
        <Link
          className="flex min-h-8 items-center gap-2 rounded-control px-2 text-aro-md text-aro-ink-3 hover:bg-aro-hover hover:text-aro-ink"
          to="/capabilities?tab=connectors"
        >
          <Codicon name="plug" />
          {t.connectorsPage.title}
        </Link>
      )}
    </div>
  )
}
