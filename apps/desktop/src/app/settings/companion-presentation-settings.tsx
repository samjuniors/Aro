import { useStore } from '@nanostores/react'
import { useEffect, useState } from 'react'

import { getVoiceOrbVisible, setVoiceOrbVisible } from '@/aro/design-axes'
import { AroWisp } from '@/components/pet/aro-wisp'
import { useI18n } from '@/i18n'
import { AudioLines, PawPrint } from '@/lib/icons'
import { cn } from '@/lib/utils'
import {
  $companionAppearance,
  type CompanionAppearance,
  resolveCompanionSkin,
  setCompanionAppearance
} from '@/store/companion-appearance'
import { $petInfo } from '@/store/pet'

import { ToggleRow } from './primitives'

/**
 * OLYQA Companion owns the optional voice-control presentation and pet visuals
 * in one Settings destination. It does NOT enable audio capture or change the
 * STT/TTS provider config; microphone permission remains in the voice engine.
 *
 * The existing legacy preference writer is intentional: old installs and
 * Composer/VoiceAgentOrb continue to observe the same keys and event.
 */
export type CompanionVoicePage = 'conversation' | 'transcription' | 'speech'

/** One Companion entrypoint; the provider controls themselves remain
 * on the already-validated Voice schema subpages. These links do not
 * enable the microphone or change STT/TTS configuration.
 */
export function CompanionPresentationSettings({
  onOpenVoiceSettings
}: {
  onOpenVoiceSettings?: (page: CompanionVoicePage) => void
}) {
  const { t } = useI18n()
  const [voiceControlVisible, setVoiceControlVisible] = useState(getVoiceOrbVisible)
  const appearance = useStore($companionAppearance)
  const petInfo = useStore($petInfo)
  const petReady = petInfo.enabled && Boolean(petInfo.spritesheetBase64)
  const shownSkin = resolveCompanionSkin(appearance, petReady)

  useEffect(() => {
    const sync = () => setVoiceControlVisible(getVoiceOrbVisible())
    window.addEventListener('storage', sync)
    window.addEventListener('conductor:voice:orb', sync)

    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('conductor:voice:orb', sync)
    }
  }, [])

  const updateVisibility = (visible: boolean) => {
    setVoiceOrbVisible(visible)
    setVoiceControlVisible(visible)
  }

  return (
    <section aria-label={t.aroCompanion.preferences} className="mb-5 space-y-2">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">{t.aroCompanion.title}</h3>
        <p className="text-xs leading-relaxed text-(--ui-text-tertiary)">
          One optional presence for agent activity, voice and a selected pet appearance. Voice capture only starts when
          you explicitly choose to talk. Voice providers remain configurable in Voice settings.
        </p>
      </div>
      <fieldset className="space-y-2 border-t border-(--ui-border-soft) pt-4">
        <legend className="text-xs font-medium text-foreground">{t.aroCompanion.appearance}</legend>
        <p className="text-xs leading-relaxed text-(--ui-text-tertiary)">
          Choose a visual skin. This does not enable voice, change Petdex installation, or change your agent.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              { value: 'auto', title: 'Automatic', detail: 'Selected Petdex pet if available, otherwise OLYQA Wisp.' },
              { value: 'wisp', title: 'OLYQA Wisp', detail: 'Original folded-silver OLYQA character.' },
              { value: 'orb', title: 'Classic orb', detail: 'Keep the existing voice waveform.' },
              { value: 'pet', title: 'My Petdex pet', detail: 'Show my installed pet, with a safe Wisp fallback.' }
            ] as const satisfies readonly { value: CompanionAppearance; title: string; detail: string }[]
          ).map(item => (
            <label
              className={cn(
                'flex min-h-20 cursor-pointer items-center gap-3 rounded-panel border px-3 py-2.5 transition-colors focus-within:ring-2 focus-within:ring-ring motion-reduce:transition-none',
                appearance === item.value
                  ? 'border-(--ui-text-secondary) bg-(--ui-bg-tertiary)'
                  : 'border-(--ui-border-soft) hover:bg-(--chrome-action-hover)'
              )}
              key={item.value}
            >
              <input
                aria-label={item.title}
                checked={appearance === item.value}
                className="sr-only"
                name="aro-companion-appearance"
                onChange={() => setCompanionAppearance(item.value)}
                type="radio"
                value={item.value}
              />
              <span
                aria-hidden="true"
                className="flex size-12 shrink-0 items-center justify-center rounded-control bg-(--ui-bg-card)"
              >
                {item.value === 'orb' ? (
                  <AudioLines className="size-6 text-(--ui-text-secondary)" />
                ) : item.value === 'pet' ? (
                  <PawPrint className="size-6 text-(--ui-text-secondary)" />
                ) : (
                  <AroWisp animated={false} size={44} state="idle" />
                )}
              </span>
              <span className="min-w-0 space-y-0.5">
                <span className="block text-xs font-medium text-foreground">{item.title}</span>
                <span className="block text-xs leading-relaxed text-(--ui-text-tertiary)">{item.detail}</span>
              </span>
            </label>
          ))}
        </div>
        {appearance === 'pet' && !petReady && (
          <p className="text-xs text-(--ui-text-tertiary)" role="status">
            No Petdex artwork is currently ready. OLYQA Wisp remains visible until a pet loads.
          </p>
        )}
        <p className="text-xs text-(--ui-text-tertiary)" role="status">
          Active appearance: {shownSkin === 'wisp' ? 'OLYQA Wisp' : shownSkin === 'orb' ? 'Classic orb' : 'Petdex pet'}.
        </p>
      </fieldset>
      <ToggleRow
        checked={voiceControlVisible}
        description="Show the Companion voice and quick-chat control. Hiding it does not disable your pet, microphone permissions, or saved voice providers."
        label={t.aroCompanion.showVoice}
        onChange={updateVisibility}
      />
      <div className="space-y-2 border-t border-(--ui-border-soft) pt-4">
        <h4 className="text-xs font-medium text-foreground">{t.aroCompanion.voiceHeading}</h4>
        <p className="max-w-lg text-xs leading-relaxed text-(--ui-text-tertiary)">
          Use one OLYQA Companion for pet visuals and optional speech. Each audio engine is configured only when you
          choose it.
        </p>
        <div aria-label={t.aroCompanion.configureVoice} className="flex flex-wrap gap-2" role="group">
          {(
            [
              { page: 'conversation', label: 'Conversation' },
              { page: 'transcription', label: 'Microphone & transcription' },
              { page: 'speech', label: 'Spoken replies' }
            ] as const
          ).map(item => (
            <button
              className="min-h-8 rounded-control border border-(--ui-border-soft) px-3 text-xs text-(--ui-text-secondary) transition-colors hover:bg-(--chrome-action-hover) hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none disabled:opacity-50"
              disabled={!onOpenVoiceSettings}
              key={item.page}
              onClick={() => onOpenVoiceSettings?.(item.page)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
