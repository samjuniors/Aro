import { useEffect, useState } from 'react'

import { ListRow } from '@/app/settings/primitives'
import { SETTING_IDS, settingElementId } from '@/app/settings/settings-manifest'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'

import {
  getMergeStrategy,
  MERGE_STRATEGIES,
  type MergeStrategy,
  setMergeStrategy
} from './design-axes'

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
    <ListRow
      action={
        <SegmentedControl
          className="capitalize"
          onChange={option => {
            setMergeStrategy(option)
            setStrategy(option)
            triggerHaptic('selection')
          }}
          options={MERGE_STRATEGIES.map(id => ({ id, label: id }))}
          value={strategy}
        />
      }
      description={t.aroUi.gitMergeStrategyHint}
      id={settingElementId(SETTING_IDS.workspace.gitMergeStrategy)}
      title={t.aroUi.gitMergeStrategy}
    />
  )
}
