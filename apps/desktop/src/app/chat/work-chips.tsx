import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'

import {
  $rightSidebarSection,
  $workspaceOpenTabs,
  type ContextSectionId,
  openWorkspaceTab
} from '@/app/right-sidebar/store'
import { IconBranch, IconFolder, IconGit, IconGlobe, IconList, IconPanelRight, IconTerminal } from '@/aro/Icons'
import { $paneVisible, isPaneVisible } from '@/components/pane-shell/tree/store'
import { Tip, TipKeybindLabel } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { repoStatusForCwd } from '@/store/coding-status'
import { $fileBrowserOpen, toggleRightSide } from '@/store/layout'
import { $reviewFiles } from '@/store/review'
import { $currentCwd } from '@/store/session'

/** The active task's work counts, published by the pinned summary so the chips read the same numbers anywhere. */
export const $workChipData = atom({ added: 0, planDone: 0, planTotal: 0, removed: 0 })

const paneOpen = () => isPaneVisible('files') || $fileBrowserOpen.get()

/** The side panel's visible section, and a press that opens a section or closes it when it is already showing. */
export function useWorkspaceSection() {
  const treeOpen = useStore($paneVisible('files'))
  const legacyOpen = useStore($fileBrowserOpen)
  const section = useStore($rightSidebarSection)
  const active: ContextSectionId | null = treeOpen || legacyOpen ? section : null

  const select = (next: ContextSectionId) => {
    if (active === next) {
      toggleRightSide()

      return
    }

    openWorkspaceTab(next)

    if (!paneOpen()) {
      toggleRightSide()
    }
  }

  return { active, select }
}

/** Changes / Terminal / Plan: the work pane's tabs. Terminal is always offered; Changes and Plan appear once the task has them. */
export function WorkChips({ inPane = false }: { inPane?: boolean }) {
  const { t } = useI18n()
  const { added, planDone, planTotal, removed } = useStore($workChipData)
  const reviewCount = useStore($reviewFiles).length
  const { active, select } = useWorkspaceSection()

  return (
    <div aria-label={t.aroSummary.workPane} className="aro-work-segments" role="group">
      {(inPane || added > 0 || removed > 0 || reviewCount > 0 || active === 'changes') && (
        <button
          aria-label={t.aroSummary.openChanges}
          aria-pressed={active === 'changes'}
          className="aro-work-chip"
          data-aro-work-chip="changes"
          onClick={() => select('changes')}
          type="button"
        >
          <IconGit size={14} />
          <span>{t.aroSummary.changes}</span>
          {added > 0 && <span className="aro-work-chip-add">+{added}</span>}
          {removed > 0 && <span className="aro-work-chip-del">−{removed}</span>}
        </button>
      )}
      {inPane &&
        (['browser', 'files'] as const).map(id => (
          <button
            aria-pressed={active === id}
            className="aro-work-chip"
            data-aro-work-chip={id}
            key={id}
            onClick={() => select(id)}
            type="button"
          >
            {id === 'browser' ? <IconGlobe size={14} /> : <IconFolder size={14} />}
            <span>{id === 'browser' ? t.aroSummary.browser : t.aroSummary.files}</span>
          </button>
        ))}
      <button
        aria-label={t.aroSummary.openTerminal}
        aria-pressed={active === 'terminal'}
        className="aro-work-chip"
        data-aro-work-chip="terminal"
        onClick={() => select('terminal')}
        type="button"
      >
        <IconTerminal size={14} />
        <span>{t.aroSummary.terminal}</span>
      </button>
      {(planTotal > 0 || active === 'plan') && (
        <button
          aria-label={t.aroSummary.openPlan}
          aria-pressed={active === 'plan'}
          className="aro-work-chip"
          data-aro-work-chip="plan"
          onClick={() => select('plan')}
          type="button"
        >
          <IconList size={14} />
          <span>{planTotal > 0 ? t.aroSummary.planProgress(planDone, planTotal) : t.aroSummary.plan}</span>
        </button>
      )}
    </div>
  )
}

/** Header side of the work pane, like Claude: a diff stat when the task has edits, and one panel toggle. The tabs live only in the pane. */
export function HeaderWorkButtons() {
  const { t } = useI18n()
  const { added, removed } = useStore($workChipData)

  return (
    <>
      {(added > 0 || removed > 0) && (
        <button
          aria-label={t.aroSummary.openChanges}
          className="aro-header-diff"
          data-aro-header-diff=""
          onClick={() => {
            openWorkspaceTab('changes')

            if (!paneOpen()) {
              toggleRightSide()
            }
          }}
          type="button"
        >
          {added > 0 && <span className="aro-work-chip-add">+{added}</span>}
          {removed > 0 && <span className="aro-work-chip-del">−{removed}</span>}
        </button>
      )}
      <PanelToggle />
    </>
  )
}

/** The side panel's one toggle. The title bar draws it itself wherever no main chat header is on screen. */
export function PanelToggle() {
  const { t } = useI18n()
  const treeOpen = useStore($paneVisible('files'))
  const legacyOpen = useStore($fileBrowserOpen)
  const open = treeOpen || legacyOpen
  const { added, removed } = useStore($workChipData)

  return (
    <Tip label={<TipKeybindLabel actionId="view.toggleRightSidebar" text={t.aroSummary.togglePanel} />} side="bottom">
      <button
        aria-label={t.aroSummary.togglePanel}
        aria-pressed={open}
        className="aro-header-icon"
        data-aro-panel-toggle=""
        onClick={() => {
          // With no tabs yet, open on the task's changes if it has any, else on the launch list.
          if (!open && !$workspaceOpenTabs.get().length && (added > 0 || removed > 0)) {
            openWorkspaceTab('changes')
          }

          toggleRightSide()
        }}
        type="button"
      >
        <IconPanelRight size={16} />
      </button>
    </Tip>
  )
}

/** Under the pane tabs, like Claude: trunk → this task's branch, with its uncommitted count. */
export function BranchBar() {
  const { t } = useI18n()
  const cwd = useStore($currentCwd)
  const status = useStore(repoStatusForCwd(cwd))

  if (!status?.branch) {
    return null
  }

  return (
    <div className="aro-branch-bar" data-aro-branch-bar="">
      {status.defaultBranch && status.defaultBranch !== status.branch ? (
        <>
          <span className="truncate">{status.defaultBranch}</span>
          <span aria-hidden="true" className="text-aro-ink-4">
            →
          </span>
        </>
      ) : null}
      <IconBranch className="shrink-0 text-aro-ink-3" size={14} />
      <span className="min-w-0 truncate text-aro-ink">{status.branch}</span>
      {status.changed > 0 ? (
        <span className="ms-auto shrink-0 text-aro-ink-3">{t.aroSummary.changedCount(status.changed)}</span>
      ) : null}
    </div>
  )
}
