import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'

import { $rightSidebarSection, type ContextSectionId, openWorkspaceTab } from '@/app/right-sidebar/store'
import { IconGit, IconList, IconTerminal } from '@/aro/Icons'
import { $paneVisible, isPaneVisible } from '@/components/pane-shell/tree/store'
import { useI18n } from '@/i18n'
import { $fileBrowserOpen, toggleRightSide } from '@/store/layout'
import { $reviewFiles } from '@/store/review'

/** The active task's work counts, published by the pinned summary so the chips read the same numbers anywhere. */
export const $workChipData = atom({ added: 0, planDone: 0, planTotal: 0, removed: 0 })

const paneOpen = () => isPaneVisible('files') || $fileBrowserOpen.get()

/** Changes / Terminal / Plan: the work pane's tabs. Terminal is always offered; Changes and Plan appear once the task has them. */
export function WorkChips() {
  const { t } = useI18n()
  const { added, planDone, planTotal, removed } = useStore($workChipData)
  const treeOpen = useStore($paneVisible('files'))
  const legacyOpen = useStore($fileBrowserOpen)
  const open = treeOpen || legacyOpen
  const section = useStore($rightSidebarSection)
  const reviewCount = useStore($reviewFiles).length
  const active: ContextSectionId | null = open ? section : null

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

  return (
    <div aria-label={t.aroSummary.workPane} className="aro-work-segments" role="group">
      {(added > 0 || removed > 0 || reviewCount > 0 || active === 'changes') && (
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
