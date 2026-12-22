import { useStore } from '@nanostores/react'
import { useEffect, useMemo } from 'react'

import {
  $prBranchBySession,
  recoverSessionPullRequests,
  refreshPullRequests,
  sessionPrKey
} from '@/store/pull-requests'
import type { SessionInfo } from '@/types/hermes'

const RECOVER_DELAY_MS = 2_000

/** Keeps `$pullRequestsByBranch` answered for the listed sessions while `wanted`. */
export function useSessionPullRequests(
  sessions: SessionInfo[],
  { ready, wanted }: { ready: boolean; wanted: boolean }
) {
  const prBranchOverrides = useStore($prBranchBySession)

  // Sessions the branch join can't answer for get one look at their own
  // transcript — a `gh pr create` in there names the PR outright. Backfills
  // whatever is loaded, whether or not the badge is on: gating it on the badge
  // meant switching PR on showed a half-empty list until a second pass caught
  // up. One request per batch of never-scanned rows, and the scanned set makes
  // that batch empty from the second pass on, so this settles to nothing.
  useEffect(() => {
    if (!ready) {
      return
    }

    const warm = window.setTimeout(() => void recoverSessionPullRequests(sessions), RECOVER_DELAY_MS)

    return () => window.clearTimeout(warm)
  }, [ready, sessions])

  // Asks about the branches on screen, so the answer can't be crowded out by a
  // busy repo's newer PRs.
  const lookupsByRepo = useMemo(() => {
    if (!wanted) {
      return {}
    }

    const byRepo: Record<string, string[]> = {}

    for (const session of sessions) {
      // The row's own key, so a session bound to a branch (or a PR number) it
      // was stamped with asks about THAT, not the branch it started on.
      const [root, lookup] = sessionPrKey(session)?.split('\n') ?? []

      if (root && lookup && !byRepo[root]?.includes(lookup)) {
        byRepo[root] = [...(byRepo[root] ?? []), lookup]
      }
    }

    return byRepo
    // prBranchOverrides is what `sessionPrKey` reads through — a recovered PR
    // has to re-ask with the key it just learned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, sessions, prBranchOverrides])

  // A stable identity for "the same question as last time", so a re-render that
  // rebuilds the map doesn't re-ask GitHub.
  const queryKey = JSON.stringify(
    Object.entries(lookupsByRepo)
      .map(([root, lookups]) => [root, [...lookups].sort()] as const)
      .sort(([a], [b]) => a.localeCompare(b))
  )

  useEffect(() => {
    if (queryKey === '[]') {
      return
    }

    const byRepo = Object.fromEntries(JSON.parse(queryKey) as [string, string[]][])

    void refreshPullRequests(byRepo)

    // A PR opens, merges or gets closed on github.com, not in here — so like
    // the project tree, re-pull when the window comes back. The store's own
    // staleness window keeps a flurry of focus events to one call per repo.
    const onActive = () => {
      if (document.visibilityState !== 'hidden') {
        void refreshPullRequests(byRepo)
      }
    }

    window.addEventListener('focus', onActive)
    document.addEventListener('visibilitychange', onActive)

    return () => {
      window.removeEventListener('focus', onActive)
      document.removeEventListener('visibilitychange', onActive)
    }
  }, [queryKey])
}
