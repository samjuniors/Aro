import { useId } from 'react'

import { OLYQA_MARK_BANDS_PATH } from '@/lib/olyqa-mark'

// The monochrome mark is the three bands alone (public/olyqa-mark-flat-black.svg).
const MARK_PATH = OLYQA_MARK_BANDS_PATH

/**
 * The OLYQA ribbon mark, filled from the bottom up to `value` (0 to 1).
 * Idle (value 0) it is a faint outline; install progress fills it with the
 * brand satin, so the welcome screen's mark is the same object the install
 * screen completes.
 */
export function AroFillMark({ size = 72, value, failed = false }: { size?: number; value: number; failed?: boolean }) {
  const id = useId().replace(/:/g, '')
  const level = Math.min(1, Math.max(0, value))
  // The mark spans y 12 to 88 of the 100 unit box; fill that band, not the box.
  const top = 88 - level * 76

  return (
    <svg
      aria-hidden="true"
      className="aro-fill-mark"
      data-failed={failed || undefined}
      height={size}
      viewBox="0 0 100 100"
      width={size}
    >
      <defs>
        <linearGradient id={`${id}-satin`} x1="0.08" x2="0.94" y1="0.03" y2="0.96">
          <stop offset="0" stopColor="var(--aro-fill-mark-a)" />
          <stop offset="0.55" stopColor="var(--aro-fill-mark-b)" />
          <stop offset="1" stopColor="var(--aro-fill-mark-a)" />
        </linearGradient>
        <clipPath id={`${id}-level`}>
          <rect className="aro-fill-mark-level" height={100} width={100} x={0} y={top} />
        </clipPath>
      </defs>
      <path className="aro-fill-mark-ghost" d={MARK_PATH} />
      <path clipPath={`url(#${id}-level)`} d={MARK_PATH} fill={`url(#${id}-satin)`} />
    </svg>
  )
}
