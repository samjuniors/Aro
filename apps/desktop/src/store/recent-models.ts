import { atom } from 'nanostores'

import { persistStringArray, storedStringArray } from '@/lib/storage'

import { modelVisibilityKey } from './model-visibility'

const STORAGE_KEY = 'aro.desktop.recent-models'
const LIMIT = 6

/** `provider::model` keys the user picked, most recent first. Feeds the OLYQA model picker's Recent list. */
export const $recentModels = atom<string[]>(storedStringArray(STORAGE_KEY))

export function recordRecentModel(provider: string, model: string): void {
  if (!provider || !model) {
    return
  }

  const key = modelVisibilityKey(provider, model)
  const next = [key, ...$recentModels.get().filter(entry => entry !== key)].slice(0, LIMIT)

  $recentModels.set(next)
  persistStringArray(STORAGE_KEY, next)
}
