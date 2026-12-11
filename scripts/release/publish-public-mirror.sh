#!/usr/bin/env bash
# Publish a snapshot of this private repo to the public runtime mirror that installed Aro clones and
# updates from (see ARO_RUNTIME_REPOSITORY in apps/desktop/electron/bootstrap-runner.ts).
#
# Each run adds ONE commit to the mirror whose tree is the given ref minus internal material, authored by
# the GitHub noreply identity. Private history, commit authors and emails never reach the mirror.
#
# Usage: ARO_MIRROR_DENY='regex' scripts/release/publish-public-mirror.sh [ref] [--push] [--tag vX.Y.Z]
#   ARO_MIRROR_DENY  required: extended regex of personal strings (names, home paths) that must not
#                    appear in the mirror. Kept out of the repo on purpose; the run fails on any match.
#   ARO_MIRROR_URL   default https://github.com/samjuniors/aro-public.git
# Without --push it only builds and checks the snapshot in a temp dir and prints where.
set -euo pipefail

ref=AroMain push=0 tag=""
while [ $# -gt 0 ]; do
  case "$1" in
    --push) push=1 ;;
    --tag) tag="$2"; shift ;;
    *) ref="$1" ;;
  esac
  shift
done
: "${ARO_MIRROR_DENY:?set ARO_MIRROR_DENY to a regex of personal strings that must not be published}"
url="${ARO_MIRROR_URL:-https://github.com/samjuniors/aro-public.git}"
branch=AroMain
# Internal notes, audits and screenshots: not needed at runtime (only referenced from comments) and not
# reviewed for personal data. Workflows stay out so the mirror never runs CI with this repo's secrets.
exclude=(.agent evidence port prototype docs/research .github/workflows contributors)

repo_root="$(git rev-parse --show-toplevel)"
sha="$(git -C "$repo_root" rev-parse --verify "$ref^{commit}")"
# An explicit template honors TMPDIR even on BSD mktemp.
if [ -n "${TMPDIR:-}" ]; then
  work="$(mktemp -d "${TMPDIR%/}/aro-mirror.XXXXXX")"
else
  work="$(mktemp -d)"
fi
trap 'rm -rf "$work"' EXIT
mirror="$work/mirror"

if git ls-remote --exit-code "$url" "refs/heads/$branch" >/dev/null 2>&1; then
  git clone --quiet --depth 1 --branch "$branch" "$url" "$mirror"
else
  git init --quiet -b "$branch" "$mirror"
  git -C "$mirror" remote add origin "$url"
fi
find "$mirror" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
git -C "$repo_root" archive "$sha" | tar -x -C "$mirror"
for path in "${exclude[@]}"; do rm -rf "${mirror:?}/$path"; done
# The inherited Hermes docs site stays private. Keep only website/static/api (the model-catalog
# snapshot aro_cli/model_catalog.py fetches from the mirror) and website/static/oauth (the MCP
# OAuth client-metadata document tools/mcp_oauth.py names).
mv "$mirror/website/static" "$work/static-keep"
rm -rf "${mirror:?}/website"
mkdir -p "$mirror/website/static"
for keep in api oauth; do mv "$work/static-keep/$keep" "$mirror/website/static/$keep"; done

scan_status=0
hits="$(grep -rIlE --exclude-dir=.git -e "$ARO_MIRROR_DENY" -- "$mirror")" || scan_status=$?
case "$scan_status" in
  0)
    echo "Refusing to publish: personal strings found in:" >&2
    echo "${hits//$mirror\//  }" >&2
    exit 1 ;;
  1) ;;  # grep completed the scan with no matches
  *)
    echo "Refusing to publish: mirror exclusion scan failed (grep exit $scan_status)" >&2
    exit 1 ;;
esac

export GIT_AUTHOR_NAME=samjuniors GIT_COMMITTER_NAME=samjuniors
export GIT_AUTHOR_EMAIL=136071252+samjuniors@users.noreply.github.com
export GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
git -C "$mirror" add -A
if git -C "$mirror" diff --cached --quiet; then
  echo "Mirror already matches ${sha:0:10}; nothing to commit."
else
  git -C "$mirror" commit --quiet -m "Aro source snapshot ${sha:0:10}"
fi
[ -n "$tag" ] && git -C "$mirror" tag -a "$tag" -m "Aro $tag"

if [ "$push" = 1 ]; then
  # `main` mirrors AroMain: the install scripts default to -Branch main for direct CLI installs.
  git -C "$mirror" push --quiet origin "$branch" "$branch:refs/heads/main" ${tag:+"refs/tags/$tag"}
  echo "Published ${sha:0:10} to $url ($branch${tag:+, $tag})."
else
  trap - EXIT
  echo "Dry run OK. Snapshot of ${sha:0:10} is in $mirror (not pushed)."
fi
