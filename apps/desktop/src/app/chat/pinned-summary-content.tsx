import { useStore } from '@nanostores/react'
import { useInRouterContext, useNavigate } from 'react-router'

import { type ContextSectionId } from '@/app/right-sidebar/store'
import { openAgentTerminal } from '@/app/right-sidebar/terminal/terminals'
import { CAPABILITIES_ROUTE, SETTINGS_ROUTE } from '@/app/routes'
import { Codicon } from '@/components/ui/codicon'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { hostPathLabel, openLink } from '@/lib/external-link'
import { normalizeOrLocalPreviewTarget } from '@/lib/local-preview'
import { openArtifact } from '@/store/artifacts'
import { repoStatusForCwd } from '@/store/coding-status'
import { $activeConnectionId, $connectionsRegistry } from '@/store/connections'
import { notifyError } from '@/store/notifications'
import { openPreview } from '@/store/preview'
import { openProjectCreate, projectNameForCwd } from '@/store/projects'
import { openReviewForPath } from '@/store/review'

import { type SummarySource, usePinnedSummaryData } from './pinned-summary-data'
import { SummaryMenu } from './pinned-summary-menu'
import type { PinnedSummaryVisibilityPreferences } from './pinned-summary-prefs'
import { type SummaryRow, SummarySection } from './pinned-summary-section'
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
      data.pullRequests.length ||
      data.processes.length ||
      summaryActiveTodo(data) ||
      data.goal ||
      counts.running ||
      counts.completed ||
      data.sideQuestions.length ||
      data.artifacts.length ||
      data.documents.length ||
      data.images.length ||
      data.links.length ||
      data.sources.length
  )
}

const SOURCE_ICONS: Record<string, string> = { folder: 'folder', image: 'file-media' }
const fileName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path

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
  const s = t.aroSummary
  const data = usePinnedSummaryData(sessionKey)
  const status = useStore(repoStatusForCwd(data.cwd))
  const inRouter = useInRouterContext()

  const activeTodo = summaryActiveTodo(data)
  const counted = data.todos.filter(todo => todo.status !== 'cancelled')
  const done = counted.filter(todo => todo.status === 'completed').length

  const openFile = async (path: string) => {
    try {
      const target = await normalizeOrLocalPreviewTarget(path, data.cwd || undefined)

      if (!target || target.previewKind === 'directory' || target.previewKind === 'missing') {
        openSection('context')

        return
      }

      openPreview(target, sessionKey)
    } catch (error) {
      notifyError(error, s.openFailed)
    }
  }

  const fileRow = (path: string, icon: string): SummaryRow => ({
    icon,
    id: path,
    label: fileName(path),
    onOpen: () => void openFile(path)
  })

  const sourceRow = (source: SummarySource): SummaryRow => ({
    icon: SOURCE_ICONS[source.kind] ?? 'file',
    id: source.id,
    label: source.label,
    onOpen: () =>
      source.path.startsWith('data:') || source.kind === 'folder' ? openSection('context') : void openFile(source.path)
  })

  // Web addresses have their own section.
  const files = data.sources.filter(source => source.kind !== 'url')

  return (
    <div className="aro-summary-content">
      <div className="aro-summary-workspace">
        <Shortcut icon="git-compare" label={s.review} onClick={() => openSection('changes')} />
        <Shortcut icon="files" label={s.files} onClick={() => openSection('files')} />
        <Shortcut icon="terminal" label={s.terminal} onClick={() => openSection('terminal')} />
        <Shortcut icon="globe" label={s.browser} onClick={() => openSection('browser')} />
        {inRouter && <PluginsShortcut />}
      </div>
      {inRouter && <EnvironmentSection cwd={data.cwd} openSection={openSection} />}
      {prefs.changes && (added > 0 || removed > 0) && (
        <button className="aro-summary-row" onClick={() => openSection('changes')} type="button">
          <Codicon name="diff-added" />
          <span className="aro-summary-label">{s.changes}</span>
          <span className="aro-summary-added">+{added.toLocaleString()}</span>
          <span className="aro-summary-removed">−{removed.toLocaleString()}</span>
        </button>
      )}
      {prefs.modifiedFiles && (
        <SummarySection
          count={status?.changed}
          rows={(status?.files ?? []).map(file => ({
            icon: file.conflicted ? 'warning' : file.untracked ? 'diff-added' : 'diff-modified',
            id: file.path,
            label: file.path,
            onOpen: () => void openReviewForPath(file.path, data.cwd)
          }))}
          title={s.modifiedFiles}
        />
      )}
      {prefs.pullRequest && (
        <SummarySection
          rows={data.pullRequests.map(pr => ({
            icon: pr.known?.state === 'merged' ? 'git-merge' : 'git-pull-request',
            id: pr.url,
            label: pr.known?.title ?? pr.repo,
            meta: `#${pr.number}`,
            onOpen: () => (pr.url === data.pullRequest?.url ? openSection('git') : openLink(pr.url))
          }))}
          title={s.pullRequests}
        />
      )}
      {prefs.goals && (activeTodo || data.goal) && (
        <div className="aro-summary-section">
          <button className="aro-summary-section-title" onClick={() => openSection('plan')} type="button">
            {s.plan}{' '}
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
      {prefs.backgroundTasks && (
        <SummarySection
          rows={data.processes.map(process => ({
            icon: process.state === 'running' ? 'terminal' : process.state === 'failed' ? 'warning' : 'check',
            id: process.id,
            label: process.title,
            onOpen: () => openAgentTerminal(process.id, process.title)
          }))}
          title={s.backgroundTasks}
        />
      )}
      {prefs.fleet && (
        <SummarySection
          count={data.agents.length || running + completed}
          rows={
            data.agents.length
              ? data.agents.map(agent => ({
                  icon: 'agent',
                  id: agent.id,
                  label: agent.title,
                  onOpen: () => openSection('fleet')
                }))
              : running + completed > 0
                ? [
                    {
                      icon: 'agent',
                      id: 'fleet',
                      label: s.fleet,
                      meta: s.agentCounts(running, completed),
                      onOpen: () => openSection('fleet')
                    }
                  ]
                : []
          }
          title={s.agents}
        />
      )}
      {prefs.sideQuestions && (
        <SummarySection
          rows={data.sideQuestions.map(item => ({
            detail: item.answer,
            icon: 'comment-discussion',
            id: item.id,
            label: item.question || s.sideQuestions
          }))}
          title={s.sideQuestions}
        />
      )}
      {prefs.artifacts && (
        <SummarySection
          rows={[
            ...[...data.artifacts].reverse().map(artifact => ({
              icon: 'sparkle',
              id: artifact.id,
              label: artifact.title,
              onOpen: () => openArtifact(artifact.id)
            })),
            ...data.images.map(path => fileRow(path, 'file-media'))
          ]}
          title={s.artifacts}
        />
      )}
      {prefs.documents && (
        <SummarySection rows={data.documents.map(path => fileRow(path, 'file'))} title={s.documents} />
      )}
      {prefs.links && (
        <SummarySection
          rows={data.links.map(url => ({
            icon: 'link',
            id: url,
            label: hostPathLabel(url),
            onOpen: () => openLink(url)
          }))}
          title={s.links}
        />
      )}
      {prefs.uploads && (
        <SummarySection rows={files.filter(source => source.attached).map(sourceRow)} title={s.uploads} />
      )}
      {prefs.sources && (
        <SummarySection
          action={{ icon: 'link-external', label: s.viewSources, onSelect: () => openSection('sources') }}
          rows={files.filter(source => !source.attached).map(sourceRow)}
          title={s.sources}
        />
      )}
      <SummaryMenu onViewContext={() => openSection('context')} />
    </div>
  )
}

function Shortcut({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button className="aro-summary-shortcut" onClick={onClick} type="button">
      <Codicon name={icon} />
      <span>{label}</span>
    </button>
  )
}

function PluginsShortcut() {
  const { t } = useI18n()
  const navigate = useNavigate()

  return (
    <Shortcut
      icon="extensions"
      label={t.aroSummary.plugins}
      onClick={() => navigate(`${CAPABILITIES_ROUTE}?tab=plugins`)}
    />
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
  const folder = cwd ? projectNameForCwd(cwd) || cwd.replace(/[/\\]+$/, '').split(/[/\\]/).pop() : null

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
            <button aria-label={cwd ?? folder} className="aro-summary-row" onClick={() => openSection('files')} type="button">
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
