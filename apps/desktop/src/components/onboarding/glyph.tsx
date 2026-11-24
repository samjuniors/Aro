import type React from 'react'

import { Button } from '@/components/ui/button'
import { Loader2 } from '@/lib/icons'
import { cn } from '@/lib/utils'

/**
 * Codex UI minimalist label: quiet, clean, and professional.
 */
export function GlyphText({ text }: { text: string }) {
  return <>{text}</>
}

export function useScramble(text: string, _active?: boolean): string {
  return text
}

export function DecodedLabel({ leaving, text }: { leaving?: boolean; text: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary transition duration-aro-panel ease-out',
        leaving ? 'translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
      )}
    >
      {text}
    </span>
  )
}

/**
 * Minimalist, professional CTA button aligned with Codex UI design tokens.
 */
export function HackeryButton({
  disabled,
  label,
  loading,
  onClick
}: {
  disabled?: boolean
  label: React.ReactNode
  loading?: boolean
  onClick: () => void
}) {
  return (
    <Button
      className="min-w-[11rem] font-medium tracking-wide"
      disabled={disabled || loading}
      onClick={onClick}
      size="default"
    >
      {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
      <span>{label}</span>
    </Button>
  )
}
