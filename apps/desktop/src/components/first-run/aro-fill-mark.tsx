import { useId } from 'react'

const MARK_PATH =
  'M13.759 4.945 C13.525 5.109 12.990 5.545 12.751 5.804 C12.512 6.063 13.117 4.611 11.966 6.887 C10.816 9.163 5.209 20.621 4.123 22.872 C3.038 25.123 3.874 23.514 3.825 23.768 C3.775 24.022 3.745 24.553 3.750 24.777 C3.755 25.001 3.797 25.250 3.862 25.449 C3.927 25.648 4.111 26.071 4.236 26.271 C4.360 26.470 4.597 26.779 4.796 26.943 C4.995 27.107 5.535 27.408 5.729 27.503 C5.924 27.598 5.993 27.652 6.252 27.652 C6.511 27.652 7.343 27.593 7.671 27.503 C8.000 27.413 7.896 27.548 8.717 26.980 C9.539 26.412 12.693 24.012 13.834 23.245 C14.974 22.479 16.772 21.503 17.270 21.229 C17.768 20.955 17.384 21.156 17.569 21.191 C17.753 21.226 18.303 21.316 18.652 21.490 C19.000 21.664 19.814 22.205 20.183 22.498 C20.551 22.792 20.922 23.141 21.415 23.694 C21.908 24.246 23.467 26.176 23.880 26.644 C24.294 27.112 24.286 27.075 24.515 27.204 C24.744 27.334 25.364 27.565 25.598 27.615 C25.832 27.665 26.111 27.608 26.271 27.578 C26.430 27.548 26.629 27.491 26.793 27.391 C26.958 27.291 27.329 27.060 27.503 26.831 C27.677 26.602 28.006 25.997 28.101 25.673 C28.195 25.349 28.223 24.697 28.213 24.403 C28.203 24.109 29.116 25.795 28.026 23.470 C26.935 21.144 21.264 9.372 20.034 6.962 C18.804 4.552 19.070 5.677 18.801 5.393 C18.532 5.109 18.251 4.963 18.017 4.833 C17.783 4.704 17.374 4.492 17.046 4.422 C16.717 4.353 15.890 4.290 15.552 4.310 C15.213 4.330 14.745 4.487 14.506 4.572 C14.267 4.656 13.993 4.781 13.759 4.945 Z M16.075 10.062 C16.219 10.161 16.553 10.420 16.747 10.659 C16.941 10.898 17.063 10.983 17.531 11.854 C17.999 12.726 20.203 16.458 20.258 17.195 C20.312 17.932 18.565 17.267 17.942 17.382 C17.320 17.496 16.212 17.825 15.589 18.054 C14.967 18.283 14.075 18.667 13.274 19.100 C12.472 19.533 10.054 21.084 9.576 21.303 C9.098 21.522 9.544 21.117 9.688 20.743 C9.833 20.370 10.047 19.772 10.659 18.502 C11.272 17.232 13.679 12.355 14.282 11.220 C14.885 10.084 14.994 10.161 15.178 9.987 C15.363 9.813 15.544 9.902 15.664 9.912 C15.783 9.922 15.930 9.962 16.075 10.062 Z'

/**
 * The OLYQA ribbon mark, filled from the bottom up to `value` (0 to 1).
 * Idle (value 0) it is a faint outline; install progress fills it with the
 * brand satin, so the welcome screen's mark is the same object the install
 * screen completes.
 */
export function AroFillMark({ size = 72, value, failed = false }: { size?: number; value: number; failed?: boolean }) {
  const id = useId().replace(/:/g, '')
  const level = Math.min(1, Math.max(0, value))
  // The mark spans y 4.3 to 27.7 of the 32 unit box; fill that band, not the box.
  const top = 27.7 - level * 23.4

  return (
    <svg aria-hidden="true" className="aro-fill-mark" data-failed={failed || undefined} height={size} viewBox="0 0 32 32" width={size}>
      <defs>
        <linearGradient id={`${id}-satin`} x1="0.08" x2="0.94" y1="0.03" y2="0.96">
          <stop offset="0" stopColor="var(--aro-fill-mark-a)" />
          <stop offset="0.55" stopColor="var(--aro-fill-mark-b)" />
          <stop offset="1" stopColor="var(--aro-fill-mark-a)" />
        </linearGradient>
        <clipPath id={`${id}-level`}>
          <rect className="aro-fill-mark-level" height={32} width={32} x={0} y={top} />
        </clipPath>
      </defs>
      <path className="aro-fill-mark-ghost" d={MARK_PATH} fillRule="evenodd" />
      <path clipPath={`url(#${id}-level)`} d={MARK_PATH} fill={`url(#${id}-satin)`} fillRule="evenodd" />
    </svg>
  )
}
