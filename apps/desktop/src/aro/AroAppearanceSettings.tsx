/** OLYQA-owned accessibility, density and optional ambience preferences. */

import { useCallback, useEffect, useState } from 'react'

import { Switch } from '@/components/ui/switch'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'
import { cn } from '@/lib/utils'

import {
  type Density,
  DENSITY_VALUES,
  getAmbientStarsEnabled,
  getDensity,
  getMotion,
  type Motion,
  MOTION_VALUES,
  setAmbientStarsEnabled,
  setDensity,
  setMotion
} from './design-axes'
import { IconPalette } from './Icons'

export function AroAppearanceSettings() {
  const { t } = useI18n()

  const [currentDensity, setCurrentDensity] = useState<Density>(getDensity)
  const [currentMotion, setCurrentMotion] = useState<Motion>(getMotion)
  const [ambientStars, setAmbientStars] = useState<boolean>(getAmbientStarsEnabled)

  // Listen for storage events (e.g. from peer windows)
  useEffect(() => {
    const handleStorage = () => {
      setCurrentDensity(getDensity())
      setCurrentMotion(getMotion())
      setAmbientStars(getAmbientStarsEnabled())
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

  return (
    <div className="mt-5 space-y-3 border-t border-(--ui-border-soft) pt-5" id="aro-appearance-settings">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <IconPalette className="text-primary" size={18} />
          <h3 className="text-aro-sm font-semibold text-foreground">{t.settings.appearance.title}</h3>
        </div>
        <p className="text-aro-xs text-muted-foreground">{t.settings.appearance.intro}</p>
      </div>

      <section className="divide-y divide-(--ui-border-soft) rounded-overlay border border-(--ui-border-soft) bg-card/40">
        {/* Density */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="space-y-0.5">
            <span className="text-aro-xs font-medium text-foreground">{t.aroAppearance.layoutDensity}</span>
            <p className="text-aro-xs text-muted-foreground">
              Adjusts sidebar navigation item heights (28px vs 34px), padding, and transcript row spacing.
            </p>
          </div>
          <div className="inline-flex rounded-panel border border-(--ui-border-soft) bg-background/80 p-0.5">
            {DENSITY_VALUES.map(density => {
              const active = currentDensity === density

              return (
                <button
                  aria-pressed={active}
                  className={cn(
                    'min-h-7 rounded-control px-3 py-1 text-aro-xs font-medium capitalize transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none',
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
            <span className="text-aro-xs font-medium text-foreground">{t.aroAppearance.animationMotion}</span>
            <p className="text-aro-xs text-muted-foreground">
              Follow system accessibility preferences or suppress non-essential animations.
            </p>
          </div>
          <div className="inline-flex rounded-panel border border-(--ui-border-soft) bg-background/80 p-0.5">
            {MOTION_VALUES.map(motion => {
              const active = currentMotion === motion

              return (
                <button
                  aria-pressed={active}
                  className={cn(
                    'min-h-7 rounded-control px-3 py-1 text-aro-xs font-medium capitalize transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none',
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
              <IconPalette className="text-primary" size={14} />
              <span className="text-aro-xs font-medium text-foreground">{t.aroAppearance.ambientLayer}</span>
            </div>
            <p className="text-aro-xs text-muted-foreground">
              Drifting starfield canvas behind idle screens. Automatically pauses on battery, weak GPU, or reduced
              motion.
            </p>
          </div>
          <Switch
            aria-label={t.aroAppearance.ambientLayer}
            checked={ambientStars}
            onCheckedChange={handleToggleAmbientStars}
          />
        </div>
      </section>
    </div>
  )
}
