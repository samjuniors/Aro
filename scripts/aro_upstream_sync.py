"""OLYQA curated upstream sync and security pre-screener (ADR 0022, Decision D-24/D-25).

Discovers, classifies, and reports candidate upstream improvements and security
fixes without automatically merging, executing, or adopting upstream code.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from aro_source_inventory import load_sources, read_json
from aro_upstream_intake import classify, tag


def prescreen_source(source: dict[str, Any], snapshot: dict[str, Any]) -> dict[str, Any]:
    """Analyze a single upstream source snapshot for security and backend candidates."""
    source_id = source["id"]
    last_sha = source.get("last_inspected_sha", "")
    history = snapshot.get("history", {})
    commits = history.get("commits", []) if isinstance(history, dict) else []

    security_advisories = []
    backend_candidates = []
    other_candidates = []

    for c in commits:
        sha = c.get("sha", "")
        subject = c.get("subject", "")
        # Extract paths if available in snapshot commit data
        paths = c.get("paths", [])
        priority = tag(subject, paths)

        candidate = {
            "sha": sha,
            "subject": subject,
            "priority": priority,
            "paths": paths,
        }

        if priority == "security-review":
            security_advisories.append(candidate)
        elif any(classify(p) == "agent-backend-candidate" for p in paths) or priority == "feature-review":
            backend_candidates.append(candidate)
        else:
            other_candidates.append(candidate)

    return {
        "id": source_id,
        "repository": source.get("repository", ""),
        "last_inspected_sha": last_sha,
        "security_advisories": security_advisories,
        "backend_candidates": backend_candidates,
        "other_candidates": other_candidates,
        "total_commits": len(commits),
    }


def generate_advisory_report(screened: list[dict[str, Any]], run_date: str) -> str:
    """Generate Markdown advisory report for human review."""
    lines = [
        f"# OLYQA Upstream Sync Advisory — {run_date}",
        "",
        "> **Operational Notice (ADR 0022):** Read-only automated pre-screening report.",
        "> Upstream code is untrusted evidence. Zero upstream commits are auto-merged or executed.",
        "",
        "## Summary",
        "",
        "| Source | Repository | Pinned SHA | Security Advisories | Backend Candidates | Total Reviewed |",
        "|:---|:---|:---|:---:|:---:|:---:|",
    ]

    for s in screened:
        lines.append(
            f"| `{s['id']}` | {s['repository']} | `{s['last_inspected_sha'][:10]}` | "
            f"**{len(s['security_advisories'])}** | {len(s['backend_candidates'])} | {s['total_commits']} |"
        )

    lines.extend(["", "---", ""])

    for s in screened:
        lines.append(f"## Source: `{s['id']}` ({s['repository']})")
        lines.append("")

        if s["security_advisories"]:
            lines.append("### 🚨 Security Advisories (Immediate Founder Review Required)")
            lines.append("")
            lines.append("| SHA | Subject | Recommendation |")
            lines.append("|:---|:---|:---|")
            for c in s["security_advisories"]:
                lines.append(f"| `{c['sha'][:10]}` | {c['subject']} | **ADAPT / CHERRY-PICK** |")
            lines.append("")
        else:
            lines.append("✅ *Zero unreviewed security advisories or CVE patches detected.*")
            lines.append("")

        if s["backend_candidates"]:
            lines.append("### 📦 Backend & Capability Candidates (Selective Intake)")
            lines.append("")
            lines.append("| SHA | Subject | Priority |")
            lines.append("|:---|:---|:---|")
            for c in s["backend_candidates"]:
                lines.append(f"| `{c['sha'][:10]}` | {c['subject']} | {c['priority']} |")
            lines.append("")

        lines.extend(["---", ""])

    lines.extend([
        "## Next Steps",
        "1. Founder reviews any flagged security advisories above.",
        "2. For approved candidates, create a temporary staging branch from `AroMain`.",
        "3. Adapt narrowly, prune unnecessary upstream assets/dependencies, verify tests, and PR into `AroMain`.",
        "",
    ])

    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources-file", type=Path, default=Path("scripts/aro_sources.json"),
                        help="Path to aro_sources.json registry")
    parser.add_argument("--snapshots-dir", type=Path, default=Path("docs/research/intake/2026-10-30/snapshots"),
                        help="Directory containing source snapshots")
    parser.add_argument("--output", type=Path, help="Target markdown advisory path")
    parser.add_argument("--json-out", type=Path, help="Target JSON summary path")
    args = parser.parse_args(argv)

    if not args.sources_file.exists():
        print(f"Error: Sources file not found: {args.sources_file}", file=sys.stderr)
        return 1

    sources = load_sources(args.sources_file)
    screened = []

    for src in sources:
        snapshot_path = args.snapshots_dir / f"{src['id']}.json"
        if not snapshot_path.exists():
            continue
        data = read_json(snapshot_path)
        screened.append(prescreen_source(src, data))

    run_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    report_md = generate_advisory_report(screened, run_date)

    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(report_md, encoding="utf-8")
        print(f"Wrote advisory report to: {args.output}")

    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps({"date": run_date, "sources": screened}, indent=2) + "\n",
                                 encoding="utf-8")
        print(f"Wrote JSON summary to: {args.json_out}")

    total_sec = sum(len(s["security_advisories"]) for s in screened)
    print(f"OLYQA upstream sync: {len(screened)} sources screened, {total_sec} security advisories flagged.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
