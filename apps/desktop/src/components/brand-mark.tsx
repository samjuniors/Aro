import { cn } from '@/lib/utils'

/** Standalone OLYQA ribbon mark. The native app icon plate is generated separately. */
export function BrandMark({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span className={cn('inline-flex size-14 shrink-0 items-center justify-center', className)} {...props}>
      <img alt="" aria-hidden="true" className="size-full object-contain" src={`${import.meta.env.BASE_URL}olyqa-icon.svg`} />
    </span>
  )
}
