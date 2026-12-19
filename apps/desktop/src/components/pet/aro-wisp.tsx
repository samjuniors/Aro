import './aro-wisp.css'

import { useId } from 'react'

import type { CompanionVisualState } from '@/store/companion-status'

/**
 * OLYQA Wisp — original, self-contained vector geometry, not a Coucou or Mochi
 * character/asset. Its folded crest and offset seam echo OLYQA's satin-silver
 * ribbon language without replacing the official OLYQA logo.
 *
 * This is only a visual presenter: no microphone, audio engine, permissions,
 * timers, agent hooks or third-party character dependencies are involved.
 */
export function AroWisp({
  size = 56,
  state = 'idle',
  animated = true
}: {
  size?: number
  state?: CompanionVisualState | 'attention'
  animated?: boolean
}) {
  const paintId = `aro-wisp-paint-${useId().replaceAll(':', '')}`

  return (
    <svg
      aria-hidden="true"
      className={`aro-wisp aro-wisp--${state}${animated ? '' : ' aro-wisp--still'}`}
      data-state={state}
      data-testid="aro-wisp"
      focusable="false"
      height={size}
      viewBox="0 0 120 120"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={paintId} x1="0" x2="0.93" y1="0.05" y2="1">
          <stop offset="0" stopColor="var(--aro-wisp-crest-light)" />
          <stop offset=".38" stopColor="var(--aro-wisp-crest-silver)" />
          <stop offset=".78" stopColor="var(--aro-wisp-crest-mid)" />
          <stop offset="1" stopColor="var(--aro-wisp-crest-shadow)" />
        </linearGradient>
      </defs>

      <circle className="aro-wisp__halo" cx="61" cy="60" fill="none" r="52" strokeWidth="2" />
      <g className="aro-wisp__body">
        {/* A folded, asymmetric leaf/wing: deliberately not an ovoid or squircle. */}
        <path
          d="M58 11 C67 14 70 25 75 29 C90 25 104 38 101 55 C100 71 90 88 74 98 C60 106 42 101 28 90 C13 78 12 59 21 45 C29 33 42 31 49 20 C52 15 55 12 58 11 Z"
          fill={`url(#${paintId})`}
          stroke="var(--aro-wisp-outline)"
          strokeOpacity=".48"
          strokeWidth="1.4"
        />
        <path
          d="M49 20 C43 39 41 60 56 86 C44 83 31 72 29 57 C27 43 39 30 49 20 Z"
          fill="var(--aro-wisp-fold)"
          opacity=".26"
        />
        <path
          d="M56 15 C61 26 67 31 78 32"
          fill="none"
          stroke="var(--aro-wisp-seam-highlight)"
          strokeLinecap="round"
          strokeOpacity=".78"
          strokeWidth="3.2"
        />
        <path
          d="M35 80 C49 98 76 101 89 80"
          fill="none"
          stroke="var(--aro-wisp-rim-highlight)"
          strokeLinecap="round"
          strokeOpacity=".26"
          strokeWidth="2"
        />
        {/* Subtle expression: keeps the rest of the face empty and legible. */}
        <g className="aro-wisp__face" fill="var(--aro-wisp-expression)">
          <ellipse className="aro-wisp__eye" cx="60" cy="55" rx="2.65" ry="3.65" />
          <ellipse className="aro-wisp__eye" cx="77" cy="54" rx="2.65" ry="3.65" />
          <path
            className="aro-wisp__mouth"
            d="M64.5 70 Q69 73.5 74 69.5"
            fill="none"
            stroke="var(--aro-wisp-expression)"
            strokeLinecap="round"
            strokeWidth="2.3"
          />
        </g>
      </g>
      {/* Small status glint is non-color-only; OLYQA also displays status text. */}
      <circle className="aro-wisp__signal" cx="98" cy="27" r="4.5" />
    </svg>
  )
}
