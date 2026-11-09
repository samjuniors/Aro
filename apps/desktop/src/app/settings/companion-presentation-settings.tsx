import { useEffect, useState } from 'react'

import { getVoiceOrbVisible, setVoiceOrbVisible } from '@/aro/design-axes'

import { ToggleRow } from './primitives'

/**
 * Aro Companion owns the optional voice-control presentation and pet visuals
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
  const [voiceControlVisible, setVoiceControlVisible] = useState(getVoiceOrbVisible)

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
    <section aria-label="Aro Companion preferences" className="mb-5 space-y-2">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">Aro Companion</h3>
        <p className="text-xs leading-relaxed text-(--ui-text-tertiary)">
          One optional presence for agent activity, voice and a selected pet appearance. Voice capture only starts when
          you explicitly choose to talk. Voice providers remain configurable in Voice settings.
        </p>
      </div>
      <ToggleRow
        checked={voiceControlVisible}
        description="Show the Companion voice and quick-chat control. Hiding it does not disable your pet, microphone permissions, or saved voice providers."
        label="Show voice control"
        onChange={updateVisibility}
      />
      <div className="space-y-2 border-t border-(--ui-border-soft) pt-4">
        <h4 className="text-xs font-medium text-foreground">Voice within Aro Companion</h4>
        <p className="max-w-lg text-xs leading-relaxed text-(--ui-text-tertiary)">
          Use one Aro Companion for pet visuals and optional speech. Each audio engine is configured only when you choose it.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Configure Aro Companion voice">
          {([
            { page: 'conversation', label: 'Conversation' },
            { page: 'transcription', label: 'Microphone & transcription' },
            { page: 'speech', label: 'Spoken replies' }
          ] as const).map(item => (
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
