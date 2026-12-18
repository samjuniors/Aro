# Competitor-watch patches and implementation index

Every competitor-watch run implements one backlog item on its own branch (`aro/cw-YYYY-MM-DD-<slug>`) and opens a
draft PR into `AroMain`. This folder keeps the `git format-patch` copy of each run's commits and an index of
every item's state, so unmerged competitor-watch work is never lost or forgotten.

- `INDEX.md` — one row per implemented item: PR, branch, state (draft PR / merged / closed-superseded / closed-unmerged), patch folder.
- `YYYY-MM-DD/` — that run's patches (implementation commits first, then the planning commit).

## Rules for any agent starting Aro work
1. Read `INDEX.md`. Every row whose state is not `merged` or `closed-superseded` is pending competitor-watch work.
2. Check the live PR state (`gh api repos/samjuniors/Aro/pulls/<n>`) — the PR, not the patch, is the source of truth.
   If the index is stale (a PR merged or closed since), correct the row.
3. Report pending items before resuming roadmap work, and when your work touches the same files, review, rebase
   or combine with that PR branch instead of redoing it.
4. Do NOT `git am` these patches automatically, and never copy them into `inbox/` (inbox patches are applied
   unreviewed by START.md step 4). Use the patch only when the PR branch is gone; apply it to a fresh branch from
   `AroMain` with `git am --3way` and open a PR for founder review.
5. Never merge a competitor-watch PR without the founder's approval.
