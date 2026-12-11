import { atom } from 'nanostores'

import { releaseTypingFocus } from '@/components/ui/keyboard-first'

/** Whether the global command palette (Cmd/Ctrl+K) is currently open. */
export const $commandPaletteOpen = atom(false)

/** Optional nested page to open when the palette next opens (e.g. `pets`). */
export const $commandPalettePage = atom<string | null>(null)

/** Optional search text to prefill when the palette next opens (type-to-search
 *  from a surface: the keystroke that opened the palette must not be lost). */
export const $commandPaletteSeed = atom<string | null>(null)

let paletteTrigger: HTMLElement | undefined

export function openCommandPalette(trigger?: HTMLElement): void {
  paletteTrigger = trigger
  $commandPaletteOpen.set(true)
}

/** Open the palette directly on a nested page (`theme`, `pets`, …). */
export function openCommandPalettePage(page: string, seed?: string): void {
  $commandPalettePage.set(page)

  if (seed) {
    $commandPaletteSeed.set(seed)
  }

  $commandPaletteOpen.set(true)
}

// Dismissal from a toolbar button returns focus to that button. Hotkey opens
// and command execution retain the composer’s existing typing-focus handoff.
function setOpen(open: boolean, restoreTrigger = false): void {
  const wasOpen = $commandPaletteOpen.get()
  const trigger = restoreTrigger ? paletteTrigger : undefined

  $commandPaletteOpen.set(open)

  if (!open) {
    paletteTrigger = undefined
    $commandPalettePage.set(null)
    $commandPaletteSeed.set(null)

    if (wasOpen) {
      if (trigger?.isConnected) {
        requestAnimationFrame(() => {
          if (!$commandPaletteOpen.get() && trigger.isConnected) {
            trigger.focus()
          }
        })
      } else {
        releaseTypingFocus()
      }
    }
  }
}

export function closeCommandPalette(): void {
  setOpen(false)
}

export function setCommandPaletteOpen(open: boolean): void {
  setOpen(open, true)
}

export function toggleCommandPalette(): void {
  setOpen(!$commandPaletteOpen.get())
}
