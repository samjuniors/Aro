"""Read-only upstream change intake for OLYQA.

It inventories commits and code-area changes but NEVER cherry-picks, commits,
merges or calls a model to decide whether upstream code is safe or useful.
"""
from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import subprocess
import sys

SHA = re.compile(r"^[0-9a-f]{40}$")


def git(*args: str, check: bool = True) -> tuple[str, int]:
    result = subprocess.run(
        ["git", *args], capture_output=True, text=True,
        encoding="utf-8", errors="replace", check=False,
    )
    if check and result.returncode:
        raise RuntimeError(f"git {args[0]} failed: {result.stderr.strip()[:500]}")
    return result.stdout.strip(), result.returncode


def resolve(ref: str) -> str:
    output, _ = git("rev-parse", "--verify", f"{ref}^{{commit}}")
    if not SHA.fullmatch(output):
        raise ValueError(f"Not a commit SHA: {ref}")
    return output


def classify(path: str) -> str:
    """Location is a review hint, not a reason to discard a feature."""
    p = path.lower()
    if p.startswith(("apps/desktop/electron/", "apps/desktop/scripts/",
                     "apps/shared/", "web/src/lib/api", "tui_gateway/",
                     "ui-tui/")):
        return "surface-adapter-or-TUI-review"
    if p.startswith(("apps/desktop/", "web/", "prototype/")):
        return "front-end-review-protect-OLYQA-UI"
    if p.startswith(("website/", "docs/", "assets/", "contributors/")):
        return "documentation-assets-or-attribution"
    if p.startswith(("tests/", "tests-js/", ".github/")):
        return "tests-or-CI"
    if p.startswith(("agent/", "tools/", "providers/", "gateway/",
                     "hermes_cli/", "cron/", "plugins/", "skills/",
                     "plugin-catalog/", "optional-skills/", "optional-mcps/",
                     "pm/", "acp_adapter/")) or p.startswith("hermes_state"):
        return "agent-backend-candidate"
    return "shared-infrastructure-review"


def tag(subject: str, paths: list[str]) -> str:
    s = subject.lower()
    if (re.search(r"\b(cve-\d|ghsa-|security|vulnerab|authz|exploit|sandbox|credential-leak)\b", s)
            or any("security/" in p or "permissions/" in p for p in paths)):
        return "security-review"
    if re.search(r"\b(fix|bug|repair|regression|race|crash)\b", s):
        return "bugfix-review"
    if re.search(r"\b(feat|feature|add|introduce|support)\b", s):
        return "feature-review"
    return "maintenance-review"


def commits(upstream: str, previous: str | None, limit: int) -> tuple[list[dict], str, bool]:
    if previous and previous == upstream:
        return [], "already-seen", False
    if previous:
        _, status = git("merge-base", "--is-ancestor", previous, upstream, check=False)
        if status == 0:
            selection, mode = f"{previous}..{upstream}", "incremental"
        else:
            selection, mode = upstream, "recent-only (previous commit not an ancestor or unavailable)"
    else:
        selection, mode = upstream, "recent-only (initial baseline)"
    raw, _ = git("log", "--no-merges", f"-n{limit + 1}", "--format=%H%x09%s", selection)
    lines = [line for line in raw.splitlines() if "\t" in line]
    overflow = len(lines) > limit
    result = []
    for line in lines[:limit]:
        sha, subject = line.split("\t", 1)
        names, _ = git("diff-tree", "--root", "--no-commit-id",
                       "--name-only", "-r", sha)
        paths = [p for p in names.splitlines() if p]
        result.append({
            "sha": sha, "subject": subject, "priority": tag(subject, paths),
            "areas": dict(sorted(Counter(classify(p) for p in paths).items())),
            "paths": paths[:12], "file_count": len(paths),
        })
    return result, mode, overflow


def snapshot(aro: str, upstream: str) -> dict:
    raw, _ = git("diff", "--name-status", "--no-renames", aro, upstream)
    summary = Counter()
    areas = Counter()
    for line in raw.splitlines():
        values = line.split("\t", 1)
        if len(values) < 2:
            continue
        code, path = values
        summary[code[:1]] += 1
        areas[classify(path)] += 1
    return {"status_counts": dict(sorted(summary.items())),
            "areas": dict(sorted(areas.items())), "paths": sum(summary.values())}


def safe(s: str) -> str:
    return s.replace("|", "\\|").replace("<", "&lt;").replace(">", "&gt;").replace("\n", " ")


def write_report(data: dict) -> str:
    head = data["upstream_head"]
    commits_found = data["commits"]
    lines = [
        "# OLYQA upstream intake — review only",
        f"<!-- aro-upstream-head:{head} -->",
        "",
        f"**Hermes upstream SHA:** `{head}`  ",
        f"**AroMain SHA:** `{data['aro_head']}`  ",
        f"**Window:** {data['mode']}  ",
        f"**Commits inspected:** {len(commits_found)}",
        "",
        "> This is a discovery report, NOT a proposed automatic merge. "
        "Paths and commit messages are untrusted upstream inputs. "
        "OLYQA user-facing identity and Desktop/Web experiences are protected.",
    ]
    if data["overflow"]:
        lines += ["", "**WARNING:** The commit window is truncated. Deepen history before approval."]
    lines += ["", "## Candidate commits", "", "| Commit | Priority hint | Summary | Areas |",
              "| --- | --- | --- | --- |"]
    if not commits_found:
        lines.append("| — | — | No newly detected upstream commits in this window | — |")
    for item in commits_found:
        areas = ", ".join(f"{k}: {v}" for k, v in item["areas"].items())
        lines.append(f"| `{item['sha'][:12]}` | {item['priority']} | "
                     f"{safe(item['subject'])} | {safe(areas)} |")
    lines += ["", "## Snapshot differences (NOT an incremental patch)",
              "", f"Total differing paths: **{data['snapshot']['paths']}**",
              "", "| Code-area review group | Differing paths |", "| --- | ---: |"]
    for area, n in data["snapshot"]["areas"].items():
        lines.append(f"| {safe(area)} | {n} |")
    lines += [
        "", "## Mandatory OLYQA integration gates", "",
        "1. Review actual upstream patch, license and dependencies. A filename is NOT approval.",
        "2. Select KEEP / ADAPT / SKIP per change; do not wholesale-copy a directory.",
        "3. Include backend improvements originating in Desktop, Web, CLI or TUI; "
        "preserve the existing OLYQA UI while adapting API contracts.",
        "4. Apply only selected changes on a separate branch based on AroMain.",
        "5. Preserve OLYQA identity: user-visible labels, commands, config, "
        "installers and update endpoints must be OLYQA-branded.",
        "6. Preserve MIT attribution, NOTICE and necessary compatibility shims.",
        "7. Require tests, security/brand review and owner approval before merging into AroMain.",
        "",
        "**This report cannot determine which changes are genuinely good.**",
    ]
    return "\n".join(lines) + "\n"


def main() -> int:
    if "--sources-file" in sys.argv[1:]:
        from aro_source_inventory import main as inventory_main
        return inventory_main()

    ap = argparse.ArgumentParser()
    ap.add_argument("--aro", default="origin/AroMain")
    ap.add_argument("--upstream", default="hermes-upstream/main")
    ap.add_argument("--previous", default="")
    ap.add_argument("--limit", type=int, default=80)
    ap.add_argument("--markdown-out", required=True)
    ap.add_argument("--json-out", required=True)
    args = ap.parse_args()
    if not 1 <= args.limit <= 300:
        ap.error("--limit must be 1..300")
    if args.previous and not SHA.fullmatch(args.previous):
        ap.error("--previous must be a full 40-digit Git SHA")
    aro, upstream = resolve(args.aro), resolve(args.upstream)
    selected, mode, overflow = commits(upstream, args.previous or None, args.limit)
    data = {
        "aro_head": aro, "upstream_head": upstream, "previous": args.previous,
        "mode": mode, "overflow": overflow, "commits": selected,
        "snapshot": snapshot(aro, upstream),
    }
    for path, content in [(args.markdown_out, write_report(data)),
                          (args.json_out, json.dumps(data, indent=2) + "\n")]:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
    print(f"OLYQA upstream intake: {len(selected)} commits ({mode}); "
          f"snapshot differences: {data['snapshot']['paths']} paths")
    return 0


if __name__ == "__main__":
    sys.exit(main())
