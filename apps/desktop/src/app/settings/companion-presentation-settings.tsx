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
export function CompanionPresentationSettings() {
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
    </section>
  )
}
