import './aro-startup-mark.css'

import { useId } from 'react'

import { useMediaQuery } from '@/hooks/use-media-query'
import { OLYQA_MARK_BANDS_PATH, OLYQA_MARK_SIGNAL_PATH } from '@/lib/olyqa-mark'
import { cn } from '@/lib/utils'

export { OLYQA_MARK_BANDS_PATH, OLYQA_MARK_SIGNAL_PATH } from '@/lib/olyqa-mark'

export interface AroStartupMarkProps extends React.SVGProps<SVGSVGElement> {
  animated?: boolean
  className?: string
  size?: number | string
}

/**
 * OLYQA startup mark.
 *
 * Crisp white bands with an Electric Mint triangle in dark mode, Deep Charcoal with
 * Signal Green in light mode (docs/brand/BRAND.md). An optional restrained light sweep
 * is masked to the bands and honours prefers-reduced-motion.
 */
export function AroStartupMark({
  animated = true,
  className,
  size = 52,
  ...props
}: AroStartupMarkProps) {
  const rawId = useId()
  // Clean alphanumeric string for valid SVG id references
  const id = rawId.replace(/[^a-zA-Z0-9-_]/g, '')
  const maskId = `olyqa-mask-${id}`
  const shimmerId = `olyqa-shimmer-${id}`

  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const shouldAnimate = animated && !reducedMotion

  return (
    <svg
      aria-hidden="true"
      className={cn('inline-block select-none overflow-visible', className)}
      data-slot="aro-startup-mark"
      focusable="false"
      height={size}
      role="presentation"
      viewBox="0 0 100 100"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <defs>
        {/* Specular light sweep gradient with soft falloff */}
        <linearGradient
          gradientTransform="rotate(22 0.5 0.5)"
          id={shimmerId}
          x1="0%"
          x2="100%"
          y1="0%"
          y2="0%"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" /> {/* design-allow: specular highlight light sweep stops */}
          <stop offset="38%" stopColor="#FFFFFF" stopOpacity="0" /> {/* design-allow: specular highlight light sweep stops */}
          <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.45" /> {/* design-allow: specular highlight light sweep stops */}
          <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.55" /> {/* design-allow: specular highlight light sweep stops */}
          <stop offset="62%" stopColor="#FFFFFF" stopOpacity="0" /> {/* design-allow: specular highlight light sweep stops */}
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" /> {/* design-allow: specular highlight light sweep stops */}
        </linearGradient>

        {/* Silhouette mask limiting the sweep to the mark's bands */}
        <mask id={maskId}>
          <path d={OLYQA_MARK_BANDS_PATH} fill="#FFFFFF" /> {/* design-allow: SVG luminance mask fill */}
        </mask>
      </defs>

      <path className="olyqa-mark-bands" d={OLYQA_MARK_BANDS_PATH} />
      <path className="olyqa-mark-signal" d={OLYQA_MARK_SIGNAL_PATH} />

      {shouldAnimate && (
        <g mask={`url(#${maskId})`}>
          <rect
            className="aro-startup-mark-shimmer"
            fill={`url(#${shimmerId})`}
            height="100"
            width="100"
            x="0"
            y="0"
          />
        </g>
      )}
    </svg>
  )
}
