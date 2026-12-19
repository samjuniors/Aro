import { useStore } from '@nanostores/react'
import { useNavigate } from 'react-router'

import { Pill } from '@/app/settings/primitives'
import { SETTING_IDS, settingElementId } from '@/app/settings/settings-manifest'
import { triggerHaptic } from '@/lib/haptics'
import { Book, ChevronRight, Users } from '@/lib/icons'
import { cn } from '@/lib/utils'

import { $aroFeatures, ARO_FEATURE_METADATA, type AroFeatureFlags, setAroFeature } from './flags'
import { ARO_AGENTS_ROUTE, ARO_DOCTOR_ROUTE, ARO_RULES_ROUTE } from './register'

/**
 * OLYQA-specific local developer controls, grouped under Advanced → Desktop.
 * No second configuration engine: flags remain backed by their existing store.
 */
export function AroDeveloperSettings() {
  const navigate = useNavigate()
  const features = useStore($aroFeatures)

  return (
    <div className="mt-5 space-y-4">
      <details className="rounded-panel border border-(--ui-border-soft) bg-card/30 p-4">
        <summary className="cursor-pointer text-aro-sm font-medium text-foreground" id={settingElementId(SETTING_IDS.advanced.experimentalFeatures)}>
          Experimental OLYQA capabilities
        </summary>
        <p className="mt-2 text-aro-xs text-muted-foreground">
          Development controls. Changing these options can affect unfinished features.
        </p>
        <div className="mt-3 divide-y divide-(--ui-border-soft)/50">
          {(Object.keys(ARO_FEATURE_METADATA) as (keyof AroFeatureFlags)[]).map(key => {
            const meta = ARO_FEATURE_METADATA[key]
            const enabled = features[key]
            return (
              <div className="flex flex-wrap items-center justify-between gap-4 py-3" key={key}>
                <div className="max-w-lg space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-aro-xs font-medium text-foreground">{meta.title}</span>
                    <Pill tone="muted">{meta.slice}</Pill>
                  </div>
                  <p className="text-aro-xs text-muted-foreground">{meta.description}</p>
                </div>
                <button
                  aria-label={`Toggle ${meta.title}`}
                  aria-pressed={enabled}
                  className={cn(
                    'rounded-control px-2.5 py-1 text-aro-xs font-medium transition-colors',
                    enabled
                      ? 'bg-accent text-accent-foreground shadow-xs'
                      : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                  )}
                  onClick={() => {
                    setAroFeature(key, !enabled)
                    triggerHaptic('selection')
                  }}
                  type="button"
                >
                  {enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            )
          })}
        </div>
      </details>

      <details className="rounded-panel border border-(--ui-border-soft) bg-card/30 p-4">
        <summary className="cursor-pointer text-aro-sm font-medium text-foreground" id={settingElementId(SETTING_IDS.advanced.aroTools)}>
          OLYQA tools and diagnostics
        </summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {([
            { label: 'Global Rules', description: 'Workspace instructions', route: ARO_RULES_ROUTE, icon: Book },
            { label: 'Agent Adapters', description: 'Agents and subagents', route: ARO_AGENTS_ROUTE, icon: Users },
            { label: 'OLYQA Doctor', description: 'Readiness and diagnostics', route: ARO_DOCTOR_ROUTE, icon: ChevronRight }
          ] as const).map(item => (
            <button
              className="rounded-panel border border-(--ui-border-soft) p-3 text-left transition-colors hover:bg-card/60 focus-visible:ring-2 focus-visible:ring-ring"
              key={item.route}
              onClick={() => navigate(item.route)}
              type="button"
            >
              <span className="flex items-center gap-1.5 text-aro-xs font-medium text-foreground">
                <item.icon className="size-3.5" />
                {item.label}
              </span>
              <span className="mt-1 block text-aro-xs text-muted-foreground">{item.description}</span>
            </button>
          ))}
        </div>
      </details>
    </div>
  )
}
