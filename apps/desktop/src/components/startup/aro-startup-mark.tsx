import './aro-startup-mark.css'

import { useId } from 'react'

import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

/**
 * Canonical folded-ribbon mark path from `assets/aro-mark.svg`.
 * Traced from approved brand source geometry (PR #19 baseline).
 */
export const ARO_RIBBON_PATH =
  'M13.759 4.945 C13.525 5.109 12.990 5.545 12.751 5.804 C12.512 6.063 13.117 4.611 11.966 6.887 C10.816 9.163 5.209 20.621 4.123 22.872 C3.038 25.123 3.874 23.514 3.825 23.768 C3.775 24.022 3.745 24.553 3.750 24.777 C3.755 25.001 3.797 25.250 3.862 25.449 C3.927 25.648 4.111 26.071 4.236 26.271 C4.360 26.470 4.597 26.779 4.796 26.943 C4.995 27.107 5.535 27.408 5.729 27.503 C5.924 27.598 5.993 27.652 6.252 27.652 C6.511 27.652 7.343 27.593 7.671 27.503 C8.000 27.413 7.896 27.548 8.717 26.980 C9.539 26.412 12.693 24.012 13.834 23.245 C14.974 22.479 16.772 21.503 17.270 21.229 C17.768 20.955 17.384 21.156 17.569 21.191 C17.753 21.226 18.303 21.316 18.652 21.490 C19.000 21.664 19.814 22.205 20.183 22.498 C20.551 22.792 20.922 23.141 21.415 23.694 C21.908 24.246 23.467 26.176 23.880 26.644 C24.294 27.112 24.286 27.075 24.515 27.204 C24.744 27.334 25.364 27.565 25.598 27.615 C25.832 27.665 26.111 27.608 26.271 27.578 C26.430 27.548 26.629 27.491 26.793 27.391 C26.958 27.291 27.329 27.060 27.503 26.831 C27.677 26.602 28.006 25.997 28.101 25.673 C28.195 25.349 28.223 24.697 28.213 24.403 C28.203 24.109 29.116 25.795 28.026 23.470 C26.935 21.144 21.264 9.372 20.034 6.962 C18.804 4.552 19.070 5.677 18.801 5.393 C18.532 5.109 18.251 4.963 18.017 4.833 C17.783 4.704 17.374 4.492 17.046 4.422 C16.717 4.353 15.890 4.290 15.552 4.310 C15.213 4.330 14.745 4.487 14.506 4.572 C14.267 4.656 13.993 4.781 13.759 4.945 Z M16.075 10.062 C16.219 10.161 16.553 10.420 16.747 10.659 C16.941 10.898 17.063 10.983 17.531 11.854 C17.999 12.726 20.203 16.458 20.258 17.195 C20.312 17.932 18.565 17.267 17.942 17.382 C17.320 17.496 16.212 17.825 15.589 18.054 C14.967 18.283 14.075 18.667 13.274 19.100 C12.472 19.533 10.054 21.084 9.576 21.303 C9.098 21.522 9.544 21.117 9.688 20.743 C9.833 20.370 10.047 19.772 10.659 18.502 C11.272 17.232 13.679 12.355 14.282 11.220 C14.885 10.084 14.994 10.161 15.178 9.987 C15.363 9.813 15.544 9.902 15.664 9.912 C15.783 9.922 15.930 9.962 16.075 10.062 Z'

export interface AroStartupMarkProps extends React.SVGProps<SVGSVGElement> {
  animated?: boolean
  className?: string
  size?: number | string
}

/**
 * Premium Aro Startup Ribbon Mark.
 *
 * Renders the approved standalone satin-silver folded ribbon logo with an optional
 * restrained specular shimmer light sweep. Restricts lighting strictly to the logo's
 * silhouette using collision-free SVG masks, supporting prefers-reduced-motion.
 */
export function AroStartupMark({
  animated = true,
  className,
  size = 132,
  ...props
}: AroStartupMarkProps) {
  const rawId = useId()
  // Clean alphanumeric string for valid SVG id references
  const id = rawId.replace(/[^a-zA-Z0-9-_]/g, '')
  const satinId = `aro-satin-${id}`
  const maskId = `aro-mask-${id}`
  const shimmerId = `aro-shimmer-${id}`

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
      viewBox="0 0 32 32"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <defs>
        {/* Canonical satin silver gradient from assets/aro-mark.svg */}
        <linearGradient
          gradientUnits="objectBoundingBox"
          id={satinId}
          x1="0.08"
          x2="0.94"
          y1="0.03"
          y2="0.96"
        >
          <stop offset="0%" stopColor="#F7F8FA" /> {/* design-allow: canonical satin ribbon SVG gradient stops */}
          <stop offset="32%" stopColor="#D7D9DF" /> {/* design-allow: canonical satin ribbon SVG gradient stops */}
          <stop offset="60%" stopColor="#8F949F" /> {/* design-allow: canonical satin ribbon SVG gradient stops */}
          <stop offset="81%" stopColor="#E4E6EC" /> {/* design-allow: canonical satin ribbon SVG gradient stops */}
          <stop offset="100%" stopColor="#A5A9B3" /> {/* design-allow: canonical satin ribbon SVG gradient stops */}
        </linearGradient>

        {/* Specular shimmer beam gradient with soft falloff */}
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

        {/* Silhouette mask strictly limiting the shimmer sweep to the ribbon geometry */}
        <mask id={maskId}>
          <path d={ARO_RIBBON_PATH} fill="#FFFFFF" fillRule="evenodd" /> {/* design-allow: SVG luminance mask fill */}
        </mask>
      </defs>

      {/* Layer 1: Base ribbon shape with canonical satin-silver finish */}
      <path d={ARO_RIBBON_PATH} fill={`url(#${satinId})`} fillRule="evenodd" />

      {/* Layer 2: Subtle silver shimmer light sweep masked to the ribbon silhouette */}
      {shouldAnimate && (
        <g mask={`url(#${maskId})`}>
          <rect
            className="aro-startup-mark-shimmer"
            fill={`url(#${shimmerId})`}
            height="32"
            width="32"
            x="0"
            y="0"
          />
        </g>
      )}
    </svg>
  )
}
