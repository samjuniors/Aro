import { useStore } from '@nanostores/react'

import { Codicon } from '@/components/ui/codicon'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/i18n'

import {
  $pinnedSummaryVisibilityPrefs,
  type PinnedSummaryVisibilityPreferences,
  setPinnedSummaryVisibilityPref
} from './pinned-summary-prefs'

/** "Customize sections": ticks which sections the summary may show. */
export function SummaryMenu({ onViewContext }: { onViewContext: () => void }) {
  const { t } = useI18n()
  const s = t.aroSummary
  const prefs = useStore($pinnedSummaryVisibilityPrefs)

  const sections: [keyof PinnedSummaryVisibilityPreferences, string, string][] = [
    ['changes', 'diff-added', s.commitsChanges],
    ['modifiedFiles', 'diff-modified', s.modifiedFiles],
    ['pullRequest', 'git-pull-request', s.pullRequests],
    ['goals', 'checklist', s.goalsPlan],
    ['backgroundTasks', 'terminal', s.backgroundTasks],
    ['fleet', 'agent', s.fleetSubagents],
    ['sideQuestions', 'comment-discussion', s.sideQuestions],
    ['artifacts', 'sparkle', s.artifacts],
    ['documents', 'file', s.documents],
    ['links', 'link', s.links],
    ['uploads', 'cloud-upload', s.uploads],
    ['sources', 'book', s.sourcesContext]
  ]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="aro-summary-row aro-summary-muted" type="button">
          <Codicon name="settings" />
          <span className="aro-summary-label">{s.customizeSections}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 p-1.5 shadow-aro-e3">
        <DropdownMenuLabel className="px-2 py-1 text-aro-xs font-medium text-aro-ink-4">
          {s.visibleInSummary}
        </DropdownMenuLabel>
        {sections.map(([key, icon, label]) => (
          <DropdownMenuCheckboxItem
            checked={prefs[key]}
            className="text-aro-xs text-aro-ink"
            key={key}
            onCheckedChange={value => setPinnedSummaryVisibilityPref(key, Boolean(value))}
            // Several ticks in one visit: the menu stays open.
            onSelect={event => event.preventDefault()}
          >
            <Codicon className="text-aro-ink-3" name={icon} />
            {label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onViewContext}>
          <Codicon name="globe" />
          {s.viewContext}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
