import { useEffect, useState } from 'react'

import { SETTING_IDS, settingElementId } from '@/app/settings/settings-manifest'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'
import { cn } from '@/lib/utils'

import { getMergeStrategy, MERGE_STRATEGIES, type MergeStrategy, setMergeStrategy } from './design-axes'

/**
 * Device-local preference, intentionally NOT part of backend profile config.
 * The visible owner is Workspace → Projects, not Appearance.
 */
export function AroWorkspaceGitSettings() {
  const { t } = useI18n()

  const [strategy, setStrategy] = useState<MergeStrategy>(getMergeStrategy)

  useEffect(() => {
    const sync = () => setStrategy(getMergeStrategy())
    window.addEventListener('storage', sync)

    return () => window.removeEventListener('storage', sync)
  }, [])

  return (
    <details className="mb-5 rounded-panel border border-(--ui-border-soft) bg-card/30 p-4">
      <summary
        className="cursor-pointer text-aro-sm font-medium text-foreground"
        id={settingElementId(SETTING_IDS.workspace.gitMergeStrategy)}
      >
        Git integration preferences
      </summary>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-aro-xs font-medium text-foreground">{t.aroUi.gitMergeStrategy}</div>
          <p className="max-w-lg text-aro-xs leading-relaxed text-muted-foreground">
            Default branch integration preference. OLYQA saves this on this computer, not in your project configuration.
          </p>
        </div>
        <div
          aria-label={t.aroUi.gitMergeStrategy}
          className="inline-flex rounded-panel border border-(--ui-border-soft) bg-background/80 p-0.5"
          role="group"
        >
          {MERGE_STRATEGIES.map(option => (
            <button
              aria-pressed={strategy === option}
              className={cn(
                'rounded-control px-2.5 py-1 text-aro-xs font-medium capitalize transition-colors',
                strategy === option
                  ? 'bg-accent text-accent-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
              key={option}
              onClick={() => {
                setMergeStrategy(option)
                setStrategy(option)
                triggerHaptic('selection')
              }}
              type="button"
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    </details>
  )
}
