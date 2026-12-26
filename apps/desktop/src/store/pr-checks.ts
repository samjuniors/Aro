import { atom } from 'nanostores'

import type { HermesPrCheck, HermesPrChecks } from '@/global'
import { desktopGit } from '@/lib/desktop-git'

/** The pull request on each open folder's branch, with its CI checks. Keyed by folder. */
export const $prChecksByCwd = atom<Record<string, HermesPrChecks>>({})

const inFlight = new Set<string>()

/** Asks GitHub again. Keeps the last answer when GitHub can't be asked. */
export async function refreshPrChecks(cwd: string): Promise<void> {
  const ask = desktopGit()?.review?.prChecks

  if (!ask || inFlight.has(cwd)) {
    return
  }

  inFlight.add(cwd)

  try {
    const next = await ask(cwd)

    if (next) {
      $prChecksByCwd.set({ ...$prChecksByCwd.get(), [cwd]: next })
    }
  } catch {
    // A backend without this route, or no connection: the last answer stands.
  } finally {
    inFlight.delete(cwd)
  }
}

// What needs a look comes first.
export const CHECK_ORDER = ['fail', 'pending', 'cancel', 'pass', 'skipping'] as const

export type CheckBucket = (typeof CHECK_ORDER)[number]

export const checksIn = (checks: readonly HermesPrCheck[], bucket: CheckBucket) =>
  checks.filter(check => check.bucket === bucket)

/** One word for the whole run: red as soon as one check fails, running until the last one ends. */
export function checksState(checks: readonly HermesPrCheck[]): 'fail' | 'none' | 'pass' | 'pending' {
  return (['fail', 'pending', 'pass'] as const).find(bucket => checksIn(checks, bucket).length > 0) ?? 'none'
}

/** The open pull request in one plain line, for the model that suggests the next message. '' without one. */
export function describePrChecks(entry: HermesPrChecks | undefined): string {
  if (entry?.pr?.state !== 'open') {
    return ''
  }

  const failed = checksIn(entry.checks, 'fail').map(check => check.name)
  const state = checksState(entry.checks)

  const ci =
    state === 'fail'
      ? `failing checks: ${failed.slice(0, 5).join(', ')}`
      : { none: 'no checks', pass: 'all checks passed', pending: 'checks still running' }[state]

  return `Pull request #${entry.pr.number}${entry.pr.draft ? ' (draft)' : ''}: ${ci}`
}
