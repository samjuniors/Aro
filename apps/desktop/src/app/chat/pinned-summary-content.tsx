import { useStore } from '@nanostores/react'
import { useState } from 'react'
import { useInRouterContext, useNavigate } from 'react-router'

import { type ContextSectionId } from '@/app/right-sidebar/store'
import { openAgentTerminal } from '@/app/right-sidebar/terminal/terminals'
import { SETTINGS_ROUTE } from '@/app/routes'
import { Codicon } from '@/components/ui/codicon'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { normalizeOrLocalPreviewTarget } from '@/lib/local-preview'
import { repoStatusForCwd } from '@/store/coding-status'
import { $activeConnectionId, $connectionsRegistry } from '@/store/connections'
import { notifyError } from '@/store/notifications'
import { openPreview } from '@/store/preview'
import { openProjectCreate, projectNameForCwd } from '@/store/projects'

import type { PinnedSummaryVisibilityPreferences } from './pinned-summary'
import { usePinnedSummaryData } from './pinned-summary-data'
import { SummaryConnectors } from './summary-connectors'

interface SummaryContentProps {
  sessionKey: string
  prefs: PinnedSummaryVisibilityPreferences
  added: number
  removed: number
  running: number
  completed: number
  openSection: (section: ContextSectionId) => void
}

type SummaryData = ReturnType<typeof usePinnedSummaryData>

export function summaryActiveTodo(data: SummaryData) {
  return data.todos.find(todo => todo.status === 'in_progress') ?? data.todos.find(todo => todo.status === 'pending')
}

export function summaryHasWork(
  data: SummaryData,
  counts: Pick<SummaryContentProps, 'added' | 'completed' | 'removed' | 'running'>
): boolean {
  return Boolean(
    counts.added > 0 ||
    counts.removed > 0 ||
    data.pullRequest ||
    data.processes.length ||
    summaryActiveTodo(data) ||
    data.goal ||
    counts.running ||
    counts.completed ||
    data.sources.length
  )
}

export function PinnedSummaryContent({
  sessionKey,
  prefs,
  added,
  removed,
  running,
  completed,
  openSection
}: SummaryContentProps) {
  const { t } = useI18n()
  const data = usePinnedSummaryData(sessionKey)
  const inRouter = useInRouterContext()
  const [sourcesExpanded, setSourcesExpanded] = useState(true)

  const activeTodo = summaryActiveTodo(data)
  const counted = data.todos.filter(todo => todo.status !== 'cancelled')
  const done = counted.filter(todo => todo.status === 'completed').length

  return (
    <div className="aro-summary-content">
      {inRouter && <EnvironmentSection cwd={data.cwd} openSection={openSection} />}
      {prefs.changes && (added > 0 || removed > 0) && (
        <button className="aro-summary-row" onClick={() => openSection('changes')} type="button">
          <Codicon name="diff-added" />
          <span className="aro-summary-label">{t.aroSummary.changes}</span>
          <span className="aro-summary-added">+{added.toLocaleString()}</span>
          <span className="aro-summary-removed">−{removed.toLocaleString()}</span>
        </button>
      )}
      {prefs.pullRequest && data.pullRequest && (
        <button
          aria-label={data.pullRequest.title}
          className="aro-summary-row"
          onClick={() => openSection('git')}
          type="button"
        >
          <Codicon name="git-pull-request" />
          <span className="aro-summary-label">{data.pullRequest.title}</span>
          <span>#{data.pullRequest.number}</span>
        </button>
      )}
      {prefs.goals && (activeTodo || data.goal) && (
        <div className="aro-summary-section">
          <button className="aro-summary-section-title" onClick={() => openSection('plan')} type="button">
            Plan{' '}
            {counted.length > 0 && (
              <span>
                {done}/{counted.length}
              </span>
            )}
          </button>
          <button className="aro-summary-row" onClick={() => openSection('plan')} type="button">
            <Codicon
              className={activeTodo?.status === 'in_progress' ? 'aro-summary-spin' : undefined}
              name={activeTodo?.status === 'in_progress' ? 'loading' : 'checklist'}
            />
            <span className="aro-summary-label">{activeTodo?.content ?? data.goal?.title}</span>
          </button>
        </div>
      )}
      {prefs.backgroundTasks && data.processes.length > 0 && (
        <div className="aro-summary-section">
          <button className="aro-summary-section-title" onClick={() => openSection('terminal')} type="button">
            Background processes
          </button>
          {data.processes.map(process => (
            <button
              aria-label={process.title}
              className="aro-summary-row"
              key={process.id}
              onClick={() => openAgentTerminal(process.id, process.title)}
              type="button"
            >
              <Codicon
                name={process.state === 'running' ? 'terminal' : process.state === 'failed' ? 'warning' : 'check'}
              />
              <span className="aro-summary-label">{process.title}</span>
            </button>
          ))}
        </div>
      )}
      {prefs.fleet && (running > 0 || completed > 0 || data.agents.length > 0) && (
        <div className="aro-summary-section">
          <button className="aro-summary-section-title" onClick={() => openSection('fleet')} type="button">
            Agents
          </button>
          {data.agents.length ? (
            data.agents.map(agent => (
              <button
                aria-label={agent.title}
                className="aro-summary-row"
                key={agent.id}
                onClick={() => openSection('fleet')}
                type="button"
              >
                <Codicon name="agent" />
                <span className="aro-summary-label">{agent.title}</span>
              </button>
            ))
          ) : (
            <button className="aro-summary-row" onClick={() => openSection('fleet')} type="button">
              <Codicon name="agent" />
              <span className="aro-summary-label">{t.aroSummary.fleet}</span>
              <span>
                {running} running · {completed} done
              </span>
            </button>
          )}
        </div>
      )}
      {prefs.sources && data.sources.length > 0 && (
        <div className="aro-summary-section">
          <div className="aro-summary-section-heading">
            <button
              aria-expanded={sourcesExpanded}
              className="aro-summary-section-title"
              onClick={() => setSourcesExpanded(value => !value)}
              type="button"
            >
              Sources
              <Codicon className={sourcesExpanded ? '' : '-rotate-90'} name="chevron-down" />
            </button>
            <Tip label={t.aroSummary.viewSources}>
              <button
                aria-label={t.aroSummary.viewSources}
                className="aro-summary-icon"
                onClick={() => openSection('sources')}
                type="button"
              >
                <Codicon name="add" />
              </button>
            </Tip>
          </div>
          <div className="aro-summary-disclosure" data-open={sourcesExpanded} inert={!sourcesExpanded}>
            <div>
              {data.sources.slice(0, 3).map(source => (
                <button
                  aria-label={source.label}
                  className="aro-summary-row"
                  key={source.id}
                  onClick={() =>
                    void (async () => {
                      if (source.path.startsWith('data:') || source.kind === 'folder') {
                        openSection('context')

                        return
                      }

                      try {
                        const target = await normalizeOrLocalPreviewTarget(source.path, data.cwd || undefined)

                        if (!target || target.previewKind === 'directory' || target.previewKind === 'missing') {
                          openSection('context')

                          return
                        }

                        openPreview(target, sessionKey)
                      } catch (error) {
                        notifyError(error, 'Could not open source')
                      }
                    })()
                  }
                  type="button"
                >
                  <Codicon
                    name={
                      source.kind === 'image'
                        ? 'file-media'
                        : source.kind === 'folder'
                          ? 'folder'
                          : source.kind === 'url'
                            ? 'link'
                            : 'file'
                    }
                  />
                  <span className="aro-summary-label">{source.label}</span>
                </button>
              ))}
              {data.sources.length > 0 && (
                <button
                  className="aro-summary-row aro-summary-muted"
                  onClick={() => openSection('sources')}
                  type="button"
                >
                  <Codicon name="link" />
                  View all
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      <div className="aro-summary-workspace">
        <button className="aro-summary-row" onClick={() => openSection('files')} type="button">
          <Codicon name="files" />
          Files
        </button>
        <button className="aro-summary-row" onClick={() => openSection('terminal')} type="button">
          <Codicon name="terminal" />
          Terminal
        </button>
      </div>
    </div>
  )
}

/** Claude's "Environment" block: where the task runs, its folder and branch, then Connectors. */
function EnvironmentSection({
  cwd,
  openSection
}: {
  cwd?: null | string
  openSection: (section: ContextSectionId) => void
}) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const registry = useStore($connectionsRegistry)
  const activeId = useStore($activeConnectionId)
  const status = useStore(repoStatusForCwd(cwd))
  const active = registry?.connections?.find(c => c.id === activeId)
  const remote = Boolean(active && active.kind !== 'local')
  const folder = cwd
    ? projectNameForCwd(cwd) ||
      cwd
        .replace(/[/\\]+$/, '')
        .split(/[/\\]/)
        .pop()
    : null

  return (
    <>
      <div className="aro-summary-section">
        <div className="aro-summary-section-title">{t.aroSummary.environment}</div>
        <button className="aro-summary-row" onClick={() => navigate(`${SETTINGS_ROUTE}?tab=gateway`)} type="button">
          <Codicon name={remote ? 'cloud' : 'vm'} />
          <span className="aro-summary-label">{remote ? active?.label : t.settings.connections.kindLocal}</span>
          <Codicon className="text-aro-ink-3" name="settings-gear" />
        </button>
        {folder ? (
          <div className="aro-summary-repo">
            <button
              aria-label={cwd ?? folder}
              className="aro-summary-row"
              onClick={() => openSection('files')}
              type="button"
            >
              <Codicon name="repo" />
              <span className="aro-summary-label">{folder}</span>
            </button>
            <Tip label={t.aroSidebar.newProject}>
              <button
                aria-label={t.aroSidebar.newProject}
                className="aro-summary-icon"
                onClick={() => openProjectCreate()}
                type="button"
              >
                <Codicon name="add" />
              </button>
            </Tip>
          </div>
        ) : null}
        {status?.branch ? (
          <button className="aro-summary-row" onClick={() => openSection('changes')} type="button">
            <Codicon name="git-branch" />
            <span className="aro-summary-label">{status.branch}</span>
          </button>
        ) : null}
      </div>
      <SummaryConnectors />
    </>
  )
}
