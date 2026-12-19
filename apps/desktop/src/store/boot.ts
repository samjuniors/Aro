import { atom } from 'nanostores'

import type { DesktopBootProgress } from '@/global'
import { translateNow } from '@/i18n'

export interface DesktopBootState extends DesktopBootProgress {
  offlineMode?: boolean
  offlineModeForError?: string | null
  visible: boolean
}

const INITIAL_BOOT_STATE: DesktopBootState = {
  error: null,
  fakeMode: false,
  message: translateNow('boot.steps.startingHermesDesktop'),
  offlineMode: false,
  offlineModeForError: null,
  phase: 'renderer.init',
  progress: 2,
  running: true,
  timestamp: Date.now(),
  visible: true
}

export const $desktopBoot = atom<DesktopBootState>(INITIAL_BOOT_STATE)

function clampProgress(value: number) {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.min(100, Math.round(value)))
}

export function applyDesktopBootProgress(progress: DesktopBootProgress) {
  const current = $desktopBoot.get()
  const nextProgress = clampProgress(progress.progress)
  const mergedProgress = progress.running ? Math.max(current.progress, nextProgress) : nextProgress

  // Don't let a late progress event (error: null) clobber a previously-set
  // boot failure — failDesktopBoot is terminal for this boot cycle.
  const error = progress.error ?? (current.running ? null : current.error)

  const offlineMode =
    progress.running || !error || (current.offlineModeForError != null && current.offlineModeForError !== error)
      ? false
      : Boolean(current.offlineMode)

  $desktopBoot.set({
    ...current,
    ...progress,
    error,
    offlineMode,
    offlineModeForError: offlineMode ? (current.offlineModeForError ?? error) : null,
    progress: mergedProgress,
    visible: !offlineMode && (progress.running || mergedProgress < 100 || Boolean(error))
  })
}

export function setDesktopBootStep(step: {
  phase: string
  message: string
  progress: number
  running?: boolean
  fakeMode?: boolean
  error?: string | null
}) {
  const current = $desktopBoot.get()
  applyDesktopBootProgress({
    error: step.error ?? null,
    fakeMode: step.fakeMode ?? current.fakeMode,
    message: step.message,
    phase: step.phase,
    progress: step.progress,
    running: step.running ?? true,
    timestamp: Date.now()
  })
}

/**
 * Re-arm the boot overlay for an automatic bounded retry of a failed REMOTE
 * boot (#82679). Unlike setDesktopBootStep — whose null `error` intentionally
 * cannot clear a latched failure — this explicitly lifts the error so the
 * overlay shows the retry status instead of the terminal failure surface
 * while the retry is in flight. failDesktopBoot() re-latches when the
 * bounded retries are exhausted.
 */
export function resumeDesktopBootForRetry(message: string) {
  const current = $desktopBoot.get()
  $desktopBoot.set({
    ...current,
    error: null,
    message,
    offlineMode: false,
    offlineModeForError: null,
    phase: 'renderer.boot.retry',
    running: true,
    timestamp: Date.now(),
    visible: true
  })
}

export function completeDesktopBoot(message = translateNow('boot.ready')) {
  const current = $desktopBoot.get()
  $desktopBoot.set({
    ...current,
    error: null,
    message,
    offlineMode: false,
    offlineModeForError: null,
    phase: 'renderer.ready',
    progress: 100,
    running: false,
    timestamp: Date.now(),
    visible: false
  })
}

export function failDesktopBoot(message: string) {
  const current = $desktopBoot.get()
  $desktopBoot.set({
    ...current,
    error: message,
    message: translateNow('boot.desktopBootFailedWithMessage', message),
    offlineMode: false,
    offlineModeForError: null,
    phase: 'renderer.error',
    progress: clampProgress(current.progress),
    running: false,
    timestamp: Date.now(),
    visible: true
  })
}

/**
 * Dismiss the blocking boot-failure modal and let the user continue using
 * local OLYQA workspace surfaces (files, tasks, rules, local settings) while
 * keeping the latched backend error available for retry or recovery.
 */
export function enterOfflineWorkspaceMode() {
  const current = $desktopBoot.get()
  $desktopBoot.set({
    ...current,
    offlineMode: true,
    offlineModeForError: current.error,
    running: false,
    visible: false
  })
}

export function exitOfflineWorkspaceMode() {
  const current = $desktopBoot.get()
  $desktopBoot.set({
    ...current,
    offlineMode: false,
    offlineModeForError: null,
    visible: Boolean(current.error) || current.running
  })
}
