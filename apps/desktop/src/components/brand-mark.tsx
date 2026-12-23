import { cn } from '@/lib/utils'

/** Standalone OLYQA ribbon mark. The native app icon plate is generated separately. */
export function BrandMark({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span className={cn('inline-flex size-14 shrink-0 items-center justify-center', className)} {...props}>
      {/* Inline, not an <img>: the bands take the text colour, so the mark reads on light and dark. */}
      <svg aria-hidden="true" className="size-full text-foreground" viewBox="0 0 100 100">
        <path
          d="M41.54 52.11 L41.54 77.36 L58.32 87.45 L59.41 88 L60.23 87.59 L81.66 74.49 L81.66 52.11 L61.73 63.99 Z M38.54 25.78 L18.34 37.79 L18.34 63.44 L37.99 75.31 L38.27 75.31 L38.27 49.93 L58.32 37.79 Z M60.92 12 L41.68 23.73 L61.73 35.88 L61.73 60.03 L81.66 48.02 L81.66 24.28 L69.51 17.18 L61.73 12.27 Z"
          fill="currentColor"
        />
        <path d="M40.71 50.04 L60.30 38.18 L60.30 61.56 Z" fill="#4ADE80" />
      </svg>
    </span>
  )
}
