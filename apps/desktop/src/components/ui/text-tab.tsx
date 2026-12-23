import * as React from 'react'

import { cn } from '@/lib/utils'

function TextTabMeta({ className, ...props }: React.ComponentProps<'span'>) {
  return <span className={cn('text-[0.72em] font-normal text-(--ui-text-tertiary)', className)} {...props} />
}

interface TextTabProps extends React.ComponentProps<'button'> {
  active?: boolean
}

function TextTab({ active = false, children, className, type = 'button', ...props }: TextTabProps) {
  return (
    <button
      className={cn(
        'group/text-tab inline-flex h-7 items-center gap-1.5 rounded-control px-2.5 py-1 text-[length:var(--conversation-caption-font-size)] font-medium text-(--ui-text-tertiary) transition-[color,background-color,border-color,box-shadow,transform] duration-(--aro-dur-fast) ease-(--aro-ease-standard) hover:bg-(--ui-row-hover-background,var(--aro-hover)) hover:text-foreground active:scale-[0.98] active:bg-(--aro-active) focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:pointer-events-none disabled:opacity-50',
        active && 'bg-aro-raise text-foreground font-semibold shadow-xs border border-aro-line-soft',
        className
      )}
      data-active={active}
      type={type}
      {...props}
    >
      {React.Children.map(children, child =>
        React.isValidElement(child) && child.type === TextTabMeta ? (
          child
        ) : (
          <span>{child}</span>
        )
      )}
    </button>
  )
}

export { TextTab, TextTabMeta }
