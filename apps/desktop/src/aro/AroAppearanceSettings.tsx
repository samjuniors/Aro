/** Independent palette, accessibility and workspace preferences for the Codex UI. */

import { useStore } from '@nanostores/react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { Pill } from '@/app/settings/primitives'
import { triggerHaptic } from '@/lib/haptics'
import { Book, ChevronRight, Users } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'

import {
  type Density,
  DENSITY_VALUES,
  getAmbientStarsEnabled,
  getDensity,
  getMergeStrategy,
  getMotion,
  MERGE_STRATEGIES,
  type MergeStrategy,
  type Motion,
  MOTION_VALUES,
  setAmbientStarsEnabled,
  setDensity,
  setMergeStrategy,
  setMotion
} from './design-axes'
import { $aroFeatures, ARO_FEATURE_METADATA, type AroFeatureFlags, setAroFeature } from './flags'
import {
  IconGit,
  IconPalette,
  IconPulse,
  IconSpark
} from './Icons'
import {
  ARO_AGENTS_ROUTE,
  ARO_DOCTOR_ROUTE,
  ARO_RULES_ROUTE
} from './register'

export function AroAppearanceSettings() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const features = useStore($aroFeatures)

  const [currentDensity, setCurrentDensity] = useState<Density>(getDensity)
  const [currentMotion, setCurrentMotion] = useState<Motion>(getMotion)
  const [ambientStars, setAmbientStars] = useState<boolean>(getAmbientStarsEnabled)
  const [mergeStrategy, setMergeStrategyState] = useState<MergeStrategy>(getMergeStrategy)

  // Listen for storage events (e.g. from peer windows)
  useEffect(() => {
    const handleStorage = () => {
      setCurrentDensity(getDensity())
      setCurrentMotion(getMotion())
      setAmbientStars(getAmbientStarsEnabled())
      setMergeStrategyState(getMergeStrategy())
    }

    window.addEventListener('storage', handleStorage)

    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const handleSelectDensity = useCallback((density: Density) => {
    setCurrentDensity(density)
    setDensity(density)
    triggerHaptic('selection')
  }, [])

  const handleSelectMotion = useCallback((motion: Motion) => {
    setCurrentMotion(motion)
    setMotion(motion)
    triggerHaptic('selection')
  }, [])

  const handleToggleAmbientStars = useCallback((checked: boolean) => {
    setAmbientStars(checked)
    setAmbientStarsEnabled(checked)
    triggerHaptic('selection')
  }, [])

  const handleSelectMergeStrategy = useCallback((strategy: MergeStrategy) => {
    setMergeStrategyState(strategy)
    setMergeStrategy(strategy)
    triggerHaptic('selection')
  }, [])

  return (
    <div className="mt-8 space-y-6 border-t border-(--ui-border-soft) pt-8" id="aro-appearance-settings">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <IconPalette className="text-accent" size={18} />
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground">{t.settings.appearance.title}</h3>
          <Pill tone="muted">Aro</Pill>
        </div>
        <p className="text-xs text-muted-foreground">{t.settings.appearance.intro}</p>
      </div>

      {/* 3. Density & Motion Controls */}
      <section className="divide-y divide-(--ui-border-soft) rounded-overlay border border-(--ui-border-soft) bg-card/40">
        {/* Density */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="space-y-0.5">
            <span className="text-xs font-medium text-foreground">Layout Density</span>
            <p className="text-xs text-muted-foreground">
              Adjusts sidebar navigation item heights (28px vs 34px), padding, and transcript row spacing.
            </p>
          </div>
          <div className="inline-flex rounded-panel border border-(--ui-border-soft) bg-background/80 p-0.5">
            {DENSITY_VALUES.map(density => {
              const active = currentDensity === density

              return (
                <button
                  className={cn(
                    'rounded-control px-3 py-1 text-xs font-medium capitalize transition-colors',
                    active
                      ? 'bg-accent text-accent-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  key={density}
                  onClick={() => handleSelectDensity(density)}
                  type="button"
                >
                  {density}
                </button>
              )
            })}
          </div>
        </div>

        {/* Motion */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="space-y-0.5">
            <span className="text-xs font-medium text-foreground">Animation Motion</span>
            <p className="text-xs text-muted-foreground">
              Follow system accessibility preferences or suppress non-essential animations.
            </p>
          </div>
          <div className="inline-flex rounded-panel border border-(--ui-border-soft) bg-background/80 p-0.5">
            {MOTION_VALUES.map(motion => {
              const active = currentMotion === motion

              return (
                <button
                  className={cn(
                    'rounded-control px-3 py-1 text-xs font-medium capitalize transition-colors',
                    active
                      ? 'bg-accent text-accent-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  key={motion}
                  onClick={() => handleSelectMotion(motion)}
                  type="button"
                >
                  {motion}
                </button>
              )
            })}
          </div>
        </div>

        {/* Ambient Space Layer (Starfield) */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <IconSpark className="text-accent" size={14} />
              <span className="text-xs font-medium text-foreground">Ambient Space Layer</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Drifting starfield canvas behind idle screens. Automatically pauses on battery, weak GPU, or reduced motion (conductor.ambient.stars).
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              aria-label="Ambient Space Layer"
              checked={ambientStars}
              className="sr-only peer"
              onChange={e => handleToggleAmbientStars(e.target.checked)}
              type="checkbox"
            />
            <div className="w-9 h-5 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:bg-accent"></div>
          </label>
        </div>

        {/* Git Merge Strategy Preference */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <IconGit className="text-muted-foreground" size={14} />
              <span className="text-xs font-medium text-foreground">Preferred Git Merge Strategy</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Default branch integration strategy (local preference record in conductor.pref.merge).
            </p>
          </div>
          <div className="inline-flex rounded-panel border border-(--ui-border-soft) bg-background/80 p-0.5">
            {MERGE_STRATEGIES.map(strategy => {
              const active = mergeStrategy === strategy

              return (
                <button
                  className={cn(
                    'rounded-control px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                    active
                      ? 'bg-accent text-accent-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  key={strategy}
                  onClick={() => handleSelectMergeStrategy(strategy)}
                  type="button"
                >
                  {strategy}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* 3. Quick Links to Aro Local Surfaces */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Aro Local Surfaces & Tools
        </h4>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <button
            className="flex items-center justify-between gap-2 rounded-panel border border-(--ui-border-soft) bg-card/30 p-3 text-left hover:border-border hover:bg-card/70 transition-colors"
            onClick={() => navigate(ARO_RULES_ROUTE)}
            type="button"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Book className="size-3.5 text-accent" />
                <span className="text-xs font-medium text-foreground">Global Rules</span>
              </div>
              <p className="text-aro-xs text-muted-foreground">Workspace instructions</p>
            </div>
            <ChevronRight className="size-3 text-muted-foreground" />
          </button>

          <button
            className="flex items-center justify-between gap-2 rounded-panel border border-(--ui-border-soft) bg-card/30 p-3 text-left hover:border-border hover:bg-card/70 transition-colors"
            onClick={() => navigate(ARO_AGENTS_ROUTE)}
            type="button"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Users className="size-3.5 text-accent" />
                <span className="text-xs font-medium text-foreground">Agent Adapters</span>
              </div>
              <p className="text-aro-xs text-muted-foreground">Custom catalog & subagents</p>
            </div>
            <ChevronRight className="size-3 text-muted-foreground" />
          </button>

          <button
            className="flex items-center justify-between gap-2 rounded-panel border border-(--ui-border-soft) bg-card/30 p-3 text-left hover:border-border hover:bg-card/70 transition-colors"
            onClick={() => navigate(ARO_DOCTOR_ROUTE)}
            type="button"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <IconPulse className="text-accent" size={14} />
                <span className="text-xs font-medium text-foreground">Aro Doctor</span>
              </div>
              <p className="text-aro-xs text-muted-foreground">Readiness & diagnostics</p>
            </div>
            <ChevronRight className="size-3 text-muted-foreground" />
          </button>

        </div>
      </section>

      {/* 4. Phase 13 Vertical Feature Slices */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Experimental Features (Phase 13 Slices)
        </h4>
        <div className="divide-y divide-(--ui-border-soft)/50 rounded-panel border border-(--ui-border-soft) bg-card/30">
          {(Object.keys(ARO_FEATURE_METADATA) as (keyof AroFeatureFlags)[]).map((key) => {
            const meta = ARO_FEATURE_METADATA[key]
            const enabled = features[key]

            return (
              <div className="flex flex-wrap items-center justify-between gap-4 p-3.5" key={key}>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-foreground">{meta.title}</span>
                    <Pill tone="muted">{meta.slice}</Pill>
                  </div>
                  <p className="text-xs text-muted-foreground">{meta.description}</p>
                </div>
                <button
                  aria-label={`Toggle ${meta.title}`}
                  className={cn(
                    'rounded-control px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    enabled
                      ? 'bg-accent text-accent-foreground shadow-xs'
                      : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                  )}
                  onClick={() => {
                    triggerHaptic('tap')
                    setAroFeature(key, !enabled)
                  }}
                  type="button"
                >
                  {enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            )
          })}
        </div>
      </section>

    </div>
  )
}
