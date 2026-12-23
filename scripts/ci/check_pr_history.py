"""Check that the exact head and base of a GitHub pull request share history."""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
from pathlib import Path


_COMMIT_SHA = re.compile(r"[0-9a-f]{40}")


def _common_ancestor(event_path: Path) -> str:
    try:
        pr = json.loads(event_path.read_text(encoding="utf-8-sig"))["pull_request"]
        base, head = pr["base"]["sha"], pr["head"]["sha"]
    except (OSError, ValueError, KeyError, TypeError):
        raise ValueError("Could not read the pull request base and head from the GitHub event.") from None
    if not all(isinstance(sha, str) and _COMMIT_SHA.fullmatch(sha) for sha in (base, head)):
        raise ValueError("The GitHub event must identify the pull request base and head by commit SHA.")

    # The checked-out merge commit already contains the base as a parent.
    # Comparing it to any base ref would not check the contributor's history.
    result = subprocess.run(
        ["git", "merge-base", base, head], capture_output=True, text=True, check=False,
    )
    ancestor = result.stdout.strip()
    if result.returncode == 1:
        raise ValueError("The pull request head has no common ancestor with its target branch.")
    if result.returncode != 0 or not ancestor:
        raise ValueError("Git could not compare the pull request commits. Check the CI checkout and fetch depth.")
    return ancestor


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("event", type=Path, help="Path to the GitHub pull_request event JSON")
    args = parser.parse_args()

    status = []
    try:
        ancestor = _common_ancestor(args.event)
    except ValueError as exc:
        print(f"::error::{exc}")
        status.append({
            "source": "unrelated histories",
            "results": [{
                "kind": "action_required",
                "title": "Pull request history check failed",
                "summary": str(exc),
                "detail": "",
                "how_to_fix": (
                    "If the histories are unrelated, create a new branch from the PR's target branch, "
                    "cherry-pick the intended changes, and open a replacement PR without force-pushing."
                ),
            }],
        })
    else:
        print(f"::notice::Common ancestor of the pull request base and head: {ancestor}")

    # The live comment poller consumes the artifact in GITHUB_OUTPUT format.
    output = f"review_status={json.dumps(status)}\n"
    Path("review-status.json").write_text(output, encoding="utf-8")
    if github_output := os.environ.get("GITHUB_OUTPUT"):
        with Path(github_output).open("a", encoding="utf-8") as stream:
            stream.write(output)
    return int(bool(status))


if __name__ == "__main__":
    raise SystemExit(main())
