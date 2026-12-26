import { atom } from 'nanostores'

import { readJson, writeJson } from '@/lib/storage'

export interface PinnedSummaryVisibilityPreferences {
  artifacts: boolean
  backgroundTasks: boolean
  changes: boolean
  documents: boolean
  fleet: boolean
  goals: boolean
  links: boolean
  modifiedFiles: boolean
  pullRequest: boolean
  sideQuestions: boolean
  sources: boolean
  uploads: boolean
}

const DEFAULT_SUMMARY_PREFS: PinnedSummaryVisibilityPreferences = {
  artifacts: true,
  backgroundTasks: true,
  changes: true,
  documents: true,
  fleet: true,
  goals: true,
  links: true,
  modifiedFiles: true,
  pullRequest: true,
  sideQuestions: true,
  sources: true,
  uploads: true
}

export const PINNED_SUMMARY_PREFS_KEY = 'aro.desktop.pinnedSummaryPrefs'

/** Merged over the defaults: a choice saved before a section existed must not hide that section. */
export const readSummaryPrefs = (): PinnedSummaryVisibilityPreferences => ({
  ...DEFAULT_SUMMARY_PREFS,
  ...readJson<Partial<PinnedSummaryVisibilityPreferences>>(PINNED_SUMMARY_PREFS_KEY)
})

export const $pinnedSummaryVisibilityPrefs = atom<PinnedSummaryVisibilityPreferences>(readSummaryPrefs())

export function setPinnedSummaryVisibilityPref(key: keyof PinnedSummaryVisibilityPreferences, value: boolean) {
  const next = { ...$pinnedSummaryVisibilityPrefs.get(), [key]: value }
  $pinnedSummaryVisibilityPrefs.set(next)
  writeJson(PINNED_SUMMARY_PREFS_KEY, next)
}
