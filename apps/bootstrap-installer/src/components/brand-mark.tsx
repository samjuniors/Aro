import { cn } from '../lib/utils'

/** OLYQA symbol without an app-icon tile; the platform packaging owns that layer. */
export function BrandMark({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span className={cn('inline-flex size-14 shrink-0 items-center justify-center', className)} {...props}>
      <img alt="" aria-hidden="true" className="size-full object-contain" src="/olyqa-icon.svg" />
    </span>
  )
}
