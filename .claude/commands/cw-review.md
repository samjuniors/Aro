---
description: Daily review of pending competitor-watch PRs — check, fix, report; never merge without Sam's OK
---

Daily OLYQA start, after the scheduled competitor watch has run. $ARGUMENTS

1. Run `git fetch origin`. Read `.agent/aro-program/START.md` and follow it.
   Read the competitor-watch patch index and its rules. If they are not on your branch yet, read them from the planning branch:
   - `.agent/aro-program/evidence/competitor-watch/patches/README.md`
   - `.agent/aro-program/evidence/competitor-watch/patches/INDEX.md`
   - fallback: `git show origin/competitor-watch:<path>` for each.

2. List every item in INDEX.md whose state is not "merged" or "superseded".
   Check each one's live state with `gh api repos/samjuniors/Aro/pulls/<n>`. The PR is the truth, not the index.

3. For each pending PR, oldest first:
   - Check out its branch. Read the PR description and the linked P17 backlog item.
   - Review the diff against root `AGENTS.md` and the touched area's `AGENTS.md`.
   - Rerun the tests listed in the PR description (`scripts/run_tests.sh <paths>`; desktop: `npm run typecheck`, `npm run lint`, `npm run test:ui` in `apps/desktop`).
   - If `AroMain` has moved, merge `origin/AroMain` into the branch (no rebase, no force-push).
   - Fix real problems and failing CI on the same branch, then push.
   - If the PR branch is gone, create a fresh branch from `AroMain`, apply that day's patches with `git am --3way`, and open a new draft PR.
   - Never merge. Never copy patches into `.agent/aro-program/inbox/`.

4. Report a few lines per PR: ready to merge (yes/no), what you fixed, test results, and what needs Sam's decision. Then stop and wait.

5. Only when Sam replies "merge #<n>": squash-merge that PR only. Then, on the `competitor-watch` branch, mark the item "merged" in `patches/INDEX.md` and in the P17 backlog, and push.
