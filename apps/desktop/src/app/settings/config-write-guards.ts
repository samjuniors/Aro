import type { ConfigExpectedField } from '@/hermes'
import type { HermesConfigRecord } from '@/types/hermes'

const isPlainConfigObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * One assertion for every leaf whose value the user actually changed.
 * A precondition records the PREVIOUS GET value, never the new value;
 * dotted extension keys are supported because paths are string arrays.
 *
 * The whole config snapshot is never sent back as an "expected" document.
 * This keeps other users' unrelated edits out of stale-setting write requests.
 */
export function expectedConfigFields(
  baseline: HermesConfigRecord,
  patch: HermesConfigRecord
): ConfigExpectedField[] {
  const fields: ConfigExpectedField[] = []

  const walk = (before: Record<string, unknown>, delta: Record<string, unknown>, path: string[]) => {
    for (const [key, value] of Object.entries(delta)) {
      const nextPath = [...path, key]
      const existed = Object.prototype.hasOwnProperty.call(before, key)
      const previous = before[key]

      if (isPlainConfigObject(value) && isPlainConfigObject(previous) && Object.keys(value).length > 0) {
        walk(previous, value, nextPath)
      } else {
        fields.push({
          path: nextPath,
          present: existed,
          ...(existed ? { value: previous } : {})
        })
      }
    }
  }

  walk(baseline, patch, [])

  return fields
}

/**
 * Preserve the newest cached sibling fields when a scoped partial PUT succeeds.
 * The backend already deep-merges onto disk. Replacing the cache with a stale
 * full snapshot would reintroduce unrelated old settings in other UI surfaces.
 */
export function mergeSavedConfigPatch(
  cached: HermesConfigRecord | undefined,
  patch: HermesConfigRecord
): HermesConfigRecord {
  if (cached === undefined) {
    return patch
  }

  const result: HermesConfigRecord = { ...cached }

  for (const [key, value] of Object.entries(patch)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      throw new Error('Unsafe configuration patch')
    }

    const prior = result[key]

    if (isPlainConfigObject(prior) && isPlainConfigObject(value)) {
      Object.defineProperty(result, key, {
        configurable: true,
        enumerable: true,
        writable: true,
        value: mergeSavedConfigPatch(prior, value)
      })
    } else {
      Object.defineProperty(result, key, {
        configurable: true,
        enumerable: true,
        writable: true,
        value
      })
    }
  }

  return result
}
