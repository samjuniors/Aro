/**
 * ARO DESIGN SYSTEM — PRIMITIVE KIT (desktop port)
 *
 * Ported additively from the OLYQA Workbench prototype
 * (src/workbench/components/ui.tsx). Same components, same behaviour, one
 * difference: every token utility is namespaced to the aro layer
 * (`bg-aro-*`, `text-aro-*`, `border-aro-line`, `shadow-aro-*`,
 * `animate-aro-*`, `font-aro-*`), so these primitives only ever paint with
 * the gated OLYQA token layer (see ./tokens.css) and can never pick up — or
 * leak into — the host's own theme. `cn` is the host's existing helper.
 */

import {
  AlertDialog as UiAlertDialog,
  AlertDialogBackdrop as UiAlertDialogBackdrop,
  AlertDialogClose as UiAlertDialogClose,
  AlertDialogContent as UiAlertDialogContent,
  AlertDialogDescription as UiAlertDialogDescription,
  AlertDialogTitle as UiAlertDialogTitle,
} from '@ui-sdk/react/alert-dialog'
import { Checkbox as UiCheckbox, CheckboxIndicator as UiCheckboxIndicator } from '@ui-sdk/react/checkbox'
import {
  Dialog as UiDialog,
  DialogBackdrop as UiDialogBackdrop,
  DialogClose as UiDialogClose,
  DialogContent as UiDialogContent,
  DialogDescription as UiDialogDescription,
  DialogTitle as UiDialogTitle,
} from '@ui-sdk/react/dialog'
import {
  Menu as UiMenu,
  MenuContent as UiMenuContent,
  MenuItem as UiMenuItem,
  MenuItemIcon as UiMenuItemIcon,
  MenuSeparator as UiMenuSeparator,
  MenuTrigger as UiMenuTrigger,
} from '@ui-sdk/react/menu'
import {
  Progress as UiProgress,
  ProgressIndicator as UiProgressIndicator,
  ProgressTrack as UiProgressTrack,
} from '@ui-sdk/react/progress'
import {
  Select as UiSelect,
  SelectContent as UiSelectContent,
  SelectItem as UiSelectItem,
  SelectItemIndicator as UiSelectItemIndicator,
  SelectTrigger as UiSelectTrigger,
  SelectValue as UiSelectValue,
} from '@ui-sdk/react/select'
import { Separator as UiSeparator } from '@ui-sdk/react/separator'
import { Switch as UiSwitch, SwitchThumb as UiSwitchThumb } from '@ui-sdk/react/switch'
import { Tabs as UiTabs, TabsList as UiTabsList, TabsTab as UiTabsTab } from '@ui-sdk/react/tabs'
import { Toggle as UiToggle, ToggleGroup as UiToggleGroup, ToggleIcon as UiToggleIcon } from '@ui-sdk/react/toggle'
import { Tooltip as UiTooltip, TooltipContent as UiTooltipContent, TooltipTrigger as UiTooltipTrigger } from '@ui-sdk/react/tooltip'
import { isValidElement, useState } from 'react'
import type {
  ButtonHTMLAttributes,
  ComponentType,
  CSSProperties,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react'

import { DialogPortalContainerContext } from '@/components/ui/dialog-portal-context'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'

import { IconCheck, IconChevronDown, IconX } from './Icons'

/* ================================ BUTTON ================================ */
type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'success'
type Size = 'xs' | 'sm' | 'md' | 'lg'

const variantMap: Record<Variant, string> = {
  primary: 'bg-aro-iris text-aro-on-iris shadow-aro-e1 hover:brightness-110 active:brightness-95',
  secondary: 'bg-aro-raise text-aro-ink border border-aro-line hover:bg-aro-hover hover:border-aro-line-strong',
  ghost: 'text-aro-ink-2 hover:bg-aro-hover hover:text-aro-ink',
  outline:
    'border border-aro-line text-aro-ink-2 bg-transparent hover:border-aro-line-strong hover:text-aro-ink hover:bg-aro-hover/60',
  danger: 'bg-aro-rose-tint text-aro-rose-fg border border-aro-rose/25 hover:brightness-110',
  success: 'bg-aro-mint-tint text-aro-mint-fg border border-aro-mint/25 hover:brightness-110',
}

const sizeMap: Record<Size, string> = {
  xs: 'h-6 px-2 text-aro-xs gap-1 rounded-control',
  sm: 'h-7 px-3 text-aro-sm gap-1.5 rounded-control',
  md: 'h-8 px-3 text-aro-sm gap-2 rounded-control',
  lg: 'h-10 px-5 text-aro-md gap-2 rounded-control',
}

export function Button({
  variant = 'secondary',
  size = 'sm',
  icon: Icon,
  iconRight: IconRight,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  icon?: ComponentType<{ size?: number; className?: string }>
  iconRight?: ComponentType<{ size?: number; className?: string }>
}) {
  return (
    <button
      {...rest}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center font-medium whitespace-nowrap transition-[background-color,border-color,color,filter] duration-(--aro-dur-fast) ease-(--aro-ease-standard) select-none focus-visible:aro-ring-focus active:duration-0 disabled:pointer-events-none disabled:opacity-40 [&>svg]:shrink-0',
        variantMap[variant],
        sizeMap[size],
        className,
      )}
      type={rest.type ?? 'button'}
    >
      {Icon && <Icon size={size === 'xs' ? 12 : size === 'lg' ? 16 : 13} />}
      {children}
      {IconRight && <IconRight size={size === 'xs' ? 11 : 13} />}
    </button>
  )
}

export function IconButton({
  icon: Icon,
  label,
  active,
  size = 30,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: ComponentType<{ size?: number }>
  label?: string
  active?: boolean
  size?: number
}) {
  return (
    <button
      {...rest}
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors duration-(--aro-dur-fast) ease-(--aro-ease-standard) hover:bg-aro-hover hover:text-aro-ink focus-visible:aro-ring-focus active:bg-aro-raise active:duration-0 disabled:pointer-events-none disabled:opacity-40',
        active && 'bg-aro-iris-tint text-aro-iris-fg',
        className,
      )}
      style={{ width: size, height: size }}
      type={rest.type ?? 'button'}
    >
      <Icon size={Math.round(size * 0.5)} />
    </button>
  )
}

/* ================================ BADGE ================================ */
export type Tone = 'neutral' | 'iris' | 'cyan' | 'mint' | 'amber' | 'rose' | 'sky' | 'plum'

export const toneText: Record<Tone, string> = {
  neutral: 'text-aro-ink-3',
  iris: 'text-aro-iris-soft',
  cyan: 'text-aro-cyan',
  mint: 'text-aro-mint',
  amber: 'text-aro-amber',
  rose: 'text-aro-rose',
  sky: 'text-aro-sky',
  plum: 'text-aro-plum',
}

export const toneBg: Record<Tone, string> = {
  neutral: 'bg-aro-hover text-aro-ink-2',
  iris: 'bg-aro-iris-tint text-aro-iris-fg',
  cyan: 'bg-aro-cyan-tint text-aro-cyan-fg',
  mint: 'bg-aro-mint-tint text-aro-mint-fg',
  amber: 'bg-aro-amber-tint text-aro-amber-fg',
  rose: 'bg-aro-rose-tint text-aro-rose-fg',
  sky: 'bg-aro-sky-tint text-aro-sky-fg',
  plum: 'bg-aro-plum-tint text-aro-plum-fg',
}

export const toneDot: Record<Tone, string> = {
  neutral: 'bg-aro-line-strong',
  iris: 'bg-aro-iris',
  cyan: 'bg-aro-cyan',
  mint: 'bg-aro-mint',
  amber: 'bg-aro-amber',
  rose: 'bg-aro-rose',
  sky: 'bg-aro-sky',
  plum: 'bg-aro-plum',
}

/** Raw CSS color for a tone (inline styles: bars, rings, sparklines). */
export const toneHex = (t: Tone) => `var(--aro-${t === 'neutral' ? 'line-strong' : t})`

export function Badge({
  tone = 'neutral',
  children,
  className,
  dot,
  mono,
}: {
  tone?: Tone
  children: ReactNode
  className?: string
  dot?: boolean
  mono?: boolean
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-[2px] text-aro-xs font-medium',
        mono && 'font-aro-mono text-aro-xs',
        toneBg[tone],
        className,
      )}
    >
      {dot && <i className="size-[5px] rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-control border border-aro-line-strong/80 bg-aro-well px-1 font-aro-mono text-aro-xs leading-none font-medium text-aro-ink-3',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

/* ================================ SURFACES ================================ */
export function Panel({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cn('rounded-panel border border-aro-line-soft bg-aro-raise', className)}>
      {children}
    </div>
  )
}

export function SectionLabel({ children, className, right }: { children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <div className={cn('flex items-center justify-between gap-2 px-2.5 pt-2.5 pb-1.5', className)}>
      <span className="font-aro-mono text-aro-xs font-semibold tracking-[.14em] text-aro-ink-4 uppercase">{children}</span>
      {right}
    </div>
  )
}

export function Divider({
  className,
  orientation = 'horizontal',
  decorative,
}: {
  className?: string
  orientation?: 'horizontal' | 'vertical'
  decorative?: boolean
}) {
  return (
    <UiSeparator
      className={cn(
        orientation === 'vertical' ? 'w-px self-stretch bg-aro-line-soft' : 'h-px w-full bg-aro-line-soft',
        className,
      )}
      decorative={decorative}
      orientation={orientation}
    />
  )
}

/* ================================ FORMS ================================ */
export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      className={cn(
        'h-[32px] w-full rounded-control border border-aro-line bg-aro-sunken px-2.5 text-aro-sm text-aro-ink transition-shadow placeholder:text-aro-ink-4 focus:border-aro-iris/50 focus:aro-ring-focus focus:outline-none',
        className,
      )}
    />
  )
}

export function Menu({
  trigger,
  children,
  align = 'left',
  width = 220,
  className,
  open: controlled,
  onOpenChange,
}: {
  trigger: (open: boolean) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  width?: number
  className?: string
  open?: boolean
  onOpenChange?: (v: boolean) => void
}) {
  const [inner, setInner] = useState(false)
  const isOpen = controlled ?? inner

  const handleOpenChange = (next: boolean) => {
    setInner(next)
    onOpenChange?.(next)
  }

  const triggerNode = trigger(isOpen)

  return (
    <div className={cn('relative inline-flex', className)}>
      <UiMenu onOpenChange={handleOpenChange} open={controlled !== undefined ? controlled : inner}>
        {isValidElement(triggerNode) ? (
          <UiMenuTrigger render={triggerNode} />
        ) : (
          <UiMenuTrigger>{triggerNode}</UiMenuTrigger>
        )}
        <UiMenuContent
          align={align === 'right' ? 'end' : 'start'}
          className="aro-scroll-thin z-(--z-over-modal-content) max-h-[380px] overflow-y-auto rounded-panel border border-aro-line-strong bg-aro-overlay p-1 shadow-aro-e4 focus:outline-none"
          sideOffset={6}
          style={{ width }}
        >
          {children(() => handleOpenChange(false))}
        </UiMenuContent>
      </UiMenu>
    </div>
  )
}

export function MenuItem({
  icon,
  label,
  hint,
  active,
  onClick,
  danger,
  disabled,
}: {
  icon?: ReactNode
  label: ReactNode
  hint?: ReactNode
  active?: boolean
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <UiMenuItem
      className={cn(
        'flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-start text-aro-sm outline-none transition-colors duration-(--aro-dur-fast) ease-(--aro-ease-standard) focus-visible:aro-ring-focus data-disabled:cursor-not-allowed data-disabled:opacity-40',
        active
          ? 'bg-aro-iris-tint text-aro-iris-fg'
          : danger
            ? 'text-aro-rose data-highlighted:bg-aro-rose-tint'
            : 'text-aro-ink-2 data-highlighted:bg-aro-hover data-highlighted:text-aro-ink',
      )}
      destructive={danger}
      disabled={disabled}
      label={typeof label === 'string' ? label : undefined}
      onSelect={() => onClick?.()}
    >
      {icon && (
        <UiMenuItemIcon className="flex w-4 shrink-0 items-center justify-center">
          {icon}
        </UiMenuItemIcon>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="shrink-0 font-aro-mono text-aro-xs text-aro-ink-4">{hint}</span>}
    </UiMenuItem>
  )
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2 pt-2 pb-1 font-aro-mono text-aro-xs tracking-[.14em] text-aro-ink-4 uppercase">{children}</div>
}

export function MenuSep() {
  return <UiMenuSeparator className="my-1 h-px bg-aro-line-soft" />
}

export function Select({
  value,
  onChange,
  options,
  className,
  size = 'sm',
  align = 'left',
  bare,
  disabled,
  placeholder,
  id,
  'aria-label': ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string; hint?: string; disabled?: boolean }[]
  className?: string
  size?: 'xs' | 'sm'
  align?: 'left' | 'right'
  bare?: boolean
  disabled?: boolean
  placeholder?: string
  id?: string
  'aria-label'?: string
}) {
  const items = options.map((o) => ({ value: o.value, label: o.label, disabled: o.disabled }))

  return (
    <div className={cn('relative inline-flex', className)}>
      <UiSelect
        disabled={disabled}
        items={items}
        onValueChange={(next) => {
          if (typeof next === 'string') {
            onChange(next)
          }
        }}
        placeholder={placeholder}
        value={value}
      >
        <UiSelectTrigger
          aria-label={ariaLabel ?? 'Select option'}
          className={cn(
            'group inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-control text-aro-ink-2 transition-colors hover:text-aro-ink focus-visible:aro-ring-focus focus-visible:outline-none data-disabled:cursor-not-allowed data-disabled:opacity-40',
            !bare && 'border border-aro-line bg-aro-raise hover:border-aro-line-strong data-open:border-aro-line-strong',
            size === 'xs' ? 'h-[24px] px-1.5 text-aro-xs' : 'h-[30px] px-2 text-aro-sm',
          )}
          id={id}
        >
          <UiSelectValue className="truncate font-medium" />
          <IconChevronDown className="shrink-0 opacity-60 transition-transform group-data-open:rotate-180" size={12} />
        </UiSelectTrigger>
        <UiSelectContent
          align={align === 'right' ? 'end' : 'start'}
          className="aro-scroll-thin z-(--z-over-modal-content) max-h-[320px] min-w-[200px] overflow-y-auto rounded-panel border border-aro-line-strong bg-aro-overlay p-1 shadow-aro-e4 focus:outline-none"
          sideOffset={6}
        >
          {options.map((o) => (
            <UiSelectItem
              className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-start text-aro-sm text-aro-ink-2 outline-none transition-colors duration-(--aro-dur-fast) ease-(--aro-ease-standard) data-disabled:cursor-not-allowed data-disabled:opacity-40 data-highlighted:bg-aro-hover data-highlighted:text-aro-ink data-selected:bg-aro-iris-tint data-selected:text-aro-iris-soft"
              disabled={o.disabled}
              key={o.value}
              label={o.label}
              value={o.value}
            >
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.hint && <span className="shrink-0 font-aro-mono text-aro-xs text-aro-ink-4">{o.hint}</span>}
              <UiSelectItemIndicator className="flex shrink-0 items-center text-aro-iris-soft">
                <IconCheck size={12} />
              </UiSelectItemIndicator>
            </UiSelectItem>
          ))}
        </UiSelectContent>
      </UiSelect>
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  size = 'md',
  disabled,
  className,
  'aria-label': ariaLabel,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  size?: 'sm' | 'md'
  disabled?: boolean
  className?: string
  'aria-label'?: string
}) {
  const w = size === 'sm' ? 32 : 40
  const h = 24
  const k = size === 'sm' ? 16 : 20
  const travel = w - k - 4

  return (
    <UiSwitch
      aria-label={ariaLabel}
      checked={checked}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center rounded-full bg-aro-line-strong p-0.5 transition-colors duration-(--aro-dur-fast) ease-(--aro-ease-standard) focus-visible:aro-ring-focus data-checked:bg-aro-iris data-disabled:pointer-events-none data-disabled:opacity-40',
        className,
      )}
      disabled={disabled}
      onCheckedChange={next => onChange(next)}
      style={{ width: w, height: h }}
    >
      <UiSwitchThumb
        className="pointer-events-none block rounded-full bg-(--aro-switch-thumb) shadow-(--aro-shadow-thumb) transition-transform duration-(--aro-dur-base) ease-(--aro-ease-out) data-checked:translate-x-(--aro-toggle-offset) rtl:data-checked:-translate-x-(--aro-toggle-offset)"
        style={{
          width: k,
          height: k,
          '--aro-toggle-offset': `${travel}px`,
        } as CSSProperties}
      />
    </UiSwitch>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  items,
  className,
  size = 'sm',
  'aria-label': ariaLabel = 'Options',
}: {
  value: T
  onChange: (v: T) => void
  items: { value: T; label: string; icon?: ComponentType<{ size?: number }>; tone?: Tone }[]
  className?: string
  size?: 'sm' | 'md'
  'aria-label'?: string
}) {
  return (
    <UiToggleGroup
      aria-label={ariaLabel}
      className={cn('inline-flex items-center gap-0.5 rounded-control border border-aro-line bg-aro-sunken p-0.5', className)}
      deselectable={false}
      onValueChange={next => {
        const picked = next[0]

        if (picked !== undefined) {
          onChange(picked as T)
        }
      }}
      value={[value]}
    >
      {items.map((it) => {
        const on = it.value === value

        return (
          <UiToggle
            className={cn(
              'inline-flex min-h-6 cursor-pointer items-center gap-1.5 rounded-control font-medium text-aro-ink-3 transition-colors duration-(--aro-dur-fast) ease-(--aro-ease-standard) hover:text-aro-ink-2 focus-visible:aro-ring-focus data-pressed:bg-aro-raise data-pressed:text-aro-ink data-pressed:shadow-aro-e1 [&>svg]:shrink-0',
              size === 'md' ? 'px-3 py-[6px] text-aro-sm' : 'px-2.5 py-[4px] text-aro-xs',
              on && it.tone && toneText[it.tone],
            )}
            key={it.value}
            value={it.value}
          >
            {it.icon && (
              <UiToggleIcon>
                <it.icon size={12} />
              </UiToggleIcon>
            )}
            {it.label}
          </UiToggle>
        )
      })}
    </UiToggleGroup>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className,
  'aria-label': ariaLabel = 'Tabs',
}: {
  value: T
  onChange: (v: T) => void
  items: { value: T; label: string; count?: number }[]
  className?: string
  'aria-label'?: string
}) {
  return (
    <UiTabs
      onValueChange={next => {
        if (next !== null) {
          onChange(next as T)
        }
      }}
      value={value}
    >
      <UiTabsList aria-label={ariaLabel} className={cn('flex items-center gap-0.5', className)}>
        {items.map((it) => {
          const on = it.value === value

          return (
            <UiTabsTab
              className="relative cursor-pointer rounded-control px-2.5 py-[6px] text-aro-sm font-medium text-aro-ink-3 transition-colors hover:text-aro-ink-2 focus-visible:aro-ring-focus data-selected:text-aro-ink"
              key={it.value}
              value={it.value}
            >
              <span className="flex items-center gap-1.5">
                {it.label}
                {it.count !== undefined && (
                  <span className={cn('rounded-full px-1.5 font-aro-mono text-aro-xs', on ? 'bg-aro-iris-tint text-aro-iris-fg' : 'bg-aro-hover text-aro-ink-4')}>
                    {it.count}
                  </span>
                )}
              </span>
              {on && <span className="absolute inset-x-1.5 -bottom-[5px] h-[2px] rounded-full bg-aro-iris" />}
            </UiTabsTab>
          )
        })}
      </UiTabsList>
    </UiTabs>
  )
}

/* ================================ PROGRESS ================================ */
export function Bar({
  value,
  tone = 'iris',
  className,
  indeterminate,
  height = 4,
  'aria-label': ariaLabel,
}: {
  value?: number
  tone?: Tone
  className?: string
  indeterminate?: boolean
  height?: number
  'aria-label'?: string
}) {
  return (
    <UiProgress
      aria-label={ariaLabel ?? 'Progress'}
      className={cn('w-full', className)}
      value={indeterminate ? null : (value ?? 0)}
    >
      <UiProgressTrack
        className="w-full overflow-hidden rounded-full bg-aro-track"
        style={{ height }}
      >
        <UiProgressIndicator
          className={cn(
            'h-full rounded-full',
            indeterminate ? 'w-1/3 animate-aro-sweep' : 'transition-[width] duration-aro-hero',
          )}
          style={
            indeterminate
              ? { background: toneHex(tone) }
              : { width: `${value ?? 0}%`, background: toneHex(tone) }
          }
        />
      </UiProgressTrack>
    </UiProgress>
  )
}

export function Ring({
  value,
  size = 56,
  stroke = 5,
  tone = 'var(--aro-iris)',
  children,
}: {
  value: number
  size?: number
  stroke?: number
  tone?: string
  children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg className="-rotate-90" height={size} width={size}>
        <circle cx={size / 2} cy={size / 2} fill="none" r={r} stroke="var(--aro-track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          fill="none"
          r={r}
          stroke={tone}
          strokeDasharray={c}
          strokeDashoffset={c - (c * Math.min(value, 100)) / 100}
          strokeLinecap="round"
          strokeWidth={stroke}
          style={{ transition: 'stroke-dashoffset .7s var(--aro-ease-out-quint)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

export function Sparkline({ data, color = 'var(--aro-iris)', w = 64, h = 20 }: { data: number[]; color?: string; w?: number; h?: number }) {
  const max = Math.max(...data, 1)
  const min = Math.min(...data, 0)
  const pts = data.map((d, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - ((d - min) / (max - min || 1)) * (h - 2) - 1).toFixed(1)}`)

  return (
    <svg className="overflow-visible" height={h} width={w}>
      <polyline fill={color} opacity="0.12" points={`0,${h} ${pts.join(' ')} ${w},${h}`} stroke="none" />
      <polyline fill="none" points={pts.join(' ')} stroke={color} strokeLinejoin="round" strokeWidth="1.4" />
    </svg>
  )
}

export function Stat({
  label,
  value,
  sub,
  tone = 'neutral',
  chart,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  tone?: Tone
  chart?: number[]
}) {
  return (
    <div className="flex flex-col gap-1 rounded-panel border border-aro-line-soft bg-aro-raise p-3">
      <span className="font-aro-mono text-aro-xs font-semibold tracking-[.12em] text-aro-ink-4 uppercase">{label}</span>
      <div className="flex items-end justify-between gap-2">
        <span className={cn('text-aro-xl leading-none font-semibold tracking-tight', tone === 'neutral' ? 'text-aro-ink' : toneText[tone])}>{value}</span>
        {chart && <Sparkline data={chart} h={18} w={54} />}
      </div>
      {sub && <span className="text-aro-xs text-aro-ink-3">{sub}</span>}
    </div>
  )
}

/* ================================ MISC ================================ */
export function Tip({ label, children, side = 'top' }: { label: string; children: ReactNode; side?: 'top' | 'bottom' }) {
  return (
    <span className="inline-flex">
      <UiTooltip delay={400}>
        {isValidElement(children) ? (
          <UiTooltipTrigger render={children} />
        ) : (
          <UiTooltipTrigger render={<span tabIndex={0} />}>{children}</UiTooltipTrigger>
        )}
        <UiTooltipContent
          className="pointer-events-none z-(--z-over-modal-content) max-w-96 rounded-control border border-aro-line-strong bg-aro-overlay px-2 py-1 text-aro-xs text-aro-ink-2 shadow-(--aro-shadow-menu)"
          collisionPadding={8}
          side={side}
          sideOffset={6}
        >
          {label}
        </UiTooltipContent>
      </UiTooltip>
    </span>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: ComponentType<{ size?: number; className?: string }>
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-8 py-14 text-center">
      <div className="flex size-11 items-center justify-center rounded-panel border border-aro-line bg-aro-raise text-aro-ink-3">
        <Icon size={19} />
      </div>
      <div className="space-y-1">
        <p className="text-aro-md font-semibold text-aro-ink">{title}</p>
        <p className="max-w-[280px] text-aro-sm leading-relaxed text-aro-ink-3">{body}</p>
      </div>
      {action}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  sub,
  width = 620,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  sub?: string
  width?: number
  children: ReactNode
}) {
  const { t } = useI18n()
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null)

  return (
    <UiDialog
      onOpenChange={(next) => {
        if (!next) {
          onClose()
        }
      }}
      open={open}
    >
      <UiDialogBackdrop className="fixed inset-0 z-(--z-modal) animate-aro-fade bg-black/55 backdrop-blur-[3px]" />
      <UiDialogContent
        className="fixed left-1/2 top-[10vh] z-(--z-modal) m-0 max-h-[78vh] -translate-x-1/2 animate-aro-pop overflow-visible rounded-overlay border border-aro-line-strong bg-aro-bg p-0 shadow-aro-e4 focus:outline-none"
        ref={setContentNode}
        style={{ width, maxWidth: '94vw' }}
      >
        <div className="flex items-start justify-between gap-4 rounded-t-overlay border-b border-aro-line-soft bg-aro-raise/60 px-4 py-3">
          <div>
            <UiDialogTitle className="font-aro-display text-aro-lg font-semibold tracking-[-.015em] text-aro-ink">
              {title}
            </UiDialogTitle>
            {sub && (
              <UiDialogDescription className="mt-0.5 text-aro-sm leading-normal text-aro-ink-3">
                {sub}
              </UiDialogDescription>
            )}
          </div>
          <UiDialogClose
            aria-label={t.common.close}
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink active:bg-aro-raise focus-visible:aro-ring-focus focus-visible:outline-none"
          >
            <IconX size={14} />
          </UiDialogClose>
        </div>
        <DialogPortalContainerContext.Provider value={contentNode}>
          <div className="aro-scroll-thin max-h-[66vh] overflow-y-auto rounded-b-overlay">{children}</div>
        </DialogPortalContainerContext.Provider>
      </UiDialogContent>
    </UiDialog>
  )
}

export function Toasts({ items }: { items: { id: number; msg: string; tone: string }[] }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-10 left-1/2 z-(--z-over-modal) flex -translate-x-1/2 flex-col items-center gap-2"
      role="status"
    >
      {items.map((t) => (
        <div
          className={cn(
            'animate-aro-slide-up rounded-control border bg-aro-overlay px-3 py-2 text-aro-sm text-aro-ink shadow-aro-e3',
            t.tone === 'mint'
              ? 'border-aro-mint/30'
              : t.tone === 'rose'
                ? 'border-aro-rose/30'
                : t.tone === 'amber'
                  ? 'border-aro-amber/30'
                  : 'border-aro-iris/30',
          )}
          key={t.id}
        >
          <span className={cn('mr-2 inline-block size-[6px] rounded-full', toneDot[(t.tone as Tone) || 'iris'])} />
          {t.msg}
        </div>
      ))}
    </div>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      className={cn(
        'w-full rounded-control border border-aro-line bg-aro-well px-3 py-2 text-aro-sm text-aro-ink placeholder:text-aro-ink-4 outline-none transition-[border-color,background-color,box-shadow] duration-aro-mid focus:border-aro-line-strong focus:bg-aro-bg focus:ring-1 focus:ring-aro-iris disabled:pointer-events-none disabled:opacity-40',
        className,
      )}
    />
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  className,
  disabled = false,
  'aria-label': ariaLabel,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: ReactNode
  className?: string
  disabled?: boolean
  'aria-label'?: string
}) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer select-none items-center gap-2 text-aro-sm text-aro-ink',
        disabled && 'pointer-events-none opacity-40',
        className,
      )}
    >
      <UiCheckbox
        aria-label={label ? undefined : (ariaLabel ?? 'Checkbox')}
        checked={checked}
        className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-control border border-aro-line bg-aro-well transition-colors duration-aro-mid hover:border-aro-line-strong focus-visible:aro-ring-focus focus-visible:outline-none data-checked:border-aro-iris data-checked:bg-aro-iris data-checked:text-aro-on-iris data-disabled:cursor-not-allowed"
        disabled={disabled}
        onCheckedChange={(next) => onChange(next === true)}
      >
        <UiCheckboxIndicator className="flex items-center justify-center">
          <svg aria-hidden="true" className="size-3 fill-none stroke-current stroke-2" viewBox="0 0 16 16">
            <polyline points="3.5 8 6.5 11 12.5 5" />
          </svg>
        </UiCheckboxIndicator>
      </UiCheckbox>
      {label && <span>{label}</span>}
    </label>
  )
}

export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={cn('aro-skeleton rounded-control', className)}
    />
  )
}

export function Loader({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={cn('animate-spin text-aro-ink-3', className)}
      fill="none"
      style={{ width: size, height: size }}
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
      <path className="opacity-75" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z" fill="currentColor" />
    </svg>
  )
}

export function FieldMessage({
  children,
  className,
  tone = 'error',
}: {
  children: ReactNode
  className?: string
  tone?: 'error' | 'warn' | 'success' | 'info'
}) {
  const toneMap = {
    error: 'text-aro-rose',
    warn: 'text-aro-amber',
    success: 'text-aro-mint',
    info: 'text-aro-ink-3',
  }

  return (
    <p
      className={cn('flex items-center gap-1.5 text-aro-xs leading-4', toneMap[tone], className)}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {children}
    </p>
  )
}

export function ListRow({
  title,
  description,
  icon: Icon,
  action,
  badge,
  disabled = false,
  onClick,
  className,
  ...rest
}: Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  title: ReactNode
  description?: ReactNode
  icon?: ComponentType<{ size?: number; className?: string }> | ReactNode
  action?: ReactNode
  badge?: ReactNode
  disabled?: boolean
}) {
  const isInteractive = Boolean(onClick) && !disabled

  return (
    <div
      {...rest}
      aria-disabled={disabled || undefined}
      className={cn(
        'group flex items-center justify-between gap-3 rounded-panel border border-transparent px-3 py-2.5 transition-colors duration-aro-mid',
        isInteractive &&
        'cursor-pointer hover:bg-aro-hover/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-aro-iris',
        disabled && 'pointer-events-none opacity-40',
        className,
      )}
      onClick={disabled ? undefined : onClick}
      onKeyDown={event => {
        rest.onKeyDown?.(event)

        if (!event.defaultPrevented && isInteractive && event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          event.currentTarget.click()
        }
      }}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
    >
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <div className="flex size-7 shrink-0 items-center justify-center rounded-control bg-aro-well text-aro-ink-3 group-hover:text-aro-ink">
            {typeof Icon === 'function' ? <Icon size={14} /> : Icon}
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-aro-md font-medium text-aro-ink">{title}</span>
            {badge}
          </div>
          {description && (
            <p className="truncate text-aro-sm text-aro-ink-3">{description}</p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0 pl-2">{action}</div>}
    </div>
  )
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  retry,
  className,
}: {
  title?: string
  description?: string
  retry?: () => void
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center p-8 text-center', className)}>
      <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-aro-rose/10 text-aro-rose-fg">
        <svg className="size-5 stroke-current stroke-2 fill-none" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" x2="12" y1="8" y2="12" />
          <line x1="12" x2="12.01" y1="16" y2="16" />
        </svg>
      </div>
      <h3 className="text-aro-md font-semibold text-aro-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-aro-sm text-aro-ink-3">{description}</p>}
      {retry && (
        <div className="mt-4">
          <Button onClick={retry} size="sm" variant="secondary">
            Try again
          </Button>
        </div>
      )}
    </div>
  )
}

export function LogView({
  lines,
  className,
}: {
  lines: string[]
  className?: string
}) {
  return (
    <div
      className={cn(
        'aro-scroll-thin max-h-[300px] overflow-auto rounded-control border border-aro-line bg-aro-code p-3 font-aro-mono text-aro-mono leading-relaxed text-aro-ink-2',
        className,
      )}
    >
      {lines.map((l, i) => (
        <div className="whitespace-pre-wrap" key={i}>
          {l}
        </div>
      ))}
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  confirmPrompt,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  confirmPrompt?: string
  onConfirm: () => void
  onClose: () => void
}) {
  const { t } = useI18n()

  return (
    <UiAlertDialog
      onOpenChange={(next, details) => {
        if (!next) {
          if (details.returnValue === 'confirm') {
            onConfirm()
          }

          onClose()
        }
      }}
      open={open}
    >
      <UiAlertDialogBackdrop className="fixed inset-0 z-(--z-modal) animate-aro-fade bg-black/55 backdrop-blur-[3px]" />
      <UiAlertDialogContent
        className="fixed left-1/2 top-[10vh] z-(--z-modal) m-0 max-h-[78vh] -translate-x-1/2 animate-aro-pop overflow-hidden rounded-overlay border border-aro-line-strong bg-aro-bg p-0 shadow-aro-e4 focus:outline-none"
        style={{ width: 420, maxWidth: '94vw' }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-aro-line-soft bg-aro-raise/60 px-4 py-3">
          <UiAlertDialogTitle className="font-aro-display text-aro-lg font-semibold tracking-[-.015em] text-aro-ink">
            {title}
          </UiAlertDialogTitle>
          <UiAlertDialogClose
            aria-label={t.common.close}
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-control text-aro-ink-3 transition-colors hover:bg-aro-hover hover:text-aro-ink active:bg-aro-raise focus-visible:aro-ring-focus focus-visible:outline-none"
          >
            <IconX size={14} />
          </UiAlertDialogClose>
        </div>
        <div className="p-4">
          {description && (
            <UiAlertDialogDescription className="mb-4 text-aro-sm leading-relaxed text-aro-ink-3">
              {description}
            </UiAlertDialogDescription>
          )}
          <div className="flex items-center justify-end gap-2 border-t border-aro-line-soft pt-2">
            <UiAlertDialogClose
              className={cn(
                'inline-flex h-7 cursor-pointer select-none items-center justify-center gap-1.5 rounded-control px-3 text-aro-sm font-medium transition-[background,border-color,color,transform,filter] duration-(--aro-dur-fast) ease-(--aro-ease-standard) focus-visible:aro-ring-focus focus-visible:outline-none',
                variantMap.ghost,
              )}
            >
              {cancelLabel}
            </UiAlertDialogClose>
            <UiAlertDialogClose
              className={cn(
                'inline-flex h-7 cursor-pointer select-none items-center justify-center gap-1.5 rounded-control px-3 text-aro-sm font-medium transition-[background,border-color,color,transform,filter] duration-(--aro-dur-fast) ease-(--aro-ease-standard) focus-visible:aro-ring-focus focus-visible:outline-none',
                danger ? variantMap.danger : variantMap.primary,
              )}
              data-agent-confirm={confirmPrompt}
              value="confirm"
            >
              {confirmLabel}
            </UiAlertDialogClose>
          </div>
        </div>
      </UiAlertDialogContent>
    </UiAlertDialog>
  )
}

