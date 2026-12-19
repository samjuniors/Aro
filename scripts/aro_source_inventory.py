"""Bounded public GitHub metadata intake; upstream content is never executable.

Uses PR14's OLYQA classifiers, by samjuniors, commit 57adf82e61.
The original local-Git CLI remains available in aro_upstream_intake.py.
"""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from aro_upstream_intake import classify, tag

MAX_BYTES = 2_000_000
MAX_TOTAL_BYTES = 20_000_000
MAX_REQUESTS = 60
MAX_FILES = 3000
PAGE_SIZE = 100
FILE_STATUSES = {"added", "removed", "modified", "renamed", "copied", "changed", "unchanged"}
SOURCE_KEYS = {"id", "repository", "url", "default_branch", "license",
               "last_inspected_sha", "review_role", "owner_decision"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Redirect rejected; review source identity explicitly")


class MetadataReader:
    """One shared budget for an explicit refresh, including every source and page."""

    def __init__(self):
        self.requests = 0
        self.bytes = 0

    def page(self, url: str) -> tuple[object, bool]:
        if self.requests >= MAX_REQUESTS:
            raise ValueError("Refresh request budget exhausted")
        self.requests += 1
        request = Request(url, headers={"Accept": "application/vnd.github+json", "User-Agent": "OLYQA-read-only-intake"})
        with build_opener(NoRedirect()).open(request, timeout=20) as response:
            if response.geturl() != url:
                raise ValueError("Unexpected redirect; review source identity explicitly")
            raw = response.read(MAX_BYTES + 1)
            link = response.headers.get("Link", "")
        self.bytes += len(raw)
        if len(raw) > MAX_BYTES or self.bytes > MAX_TOTAL_BYTES:
            raise ValueError("Upstream metadata exceeds response or refresh byte budget")
        return json.loads(raw), _has_next_page(url, link)


def _has_next_page(url: str, link: str) -> bool:
    if len(link) > 8192:
        raise ValueError("Oversized pagination header")
    links = [target for target, relation in re.findall(r'<([^>]+)>;\s*rel="([^"]+)"', link) if relation == "next"]
    if not links:
        if 'rel="next"' in link:
            raise ValueError("Malformed pagination header")
        return False
    current = urlsplit(url)
    expected = parse_qs(current.query)
    expected["page"] = [str(int(expected.get("page", ["1"])[0]) + 1)]
    target = urlsplit(links[0])
    # GitHub uses immutable numeric repository routes in Link headers. They
    # signal another page only; requests still use our validated owner/repo.
    route = current.path.split("/", 4)[-1]
    same_route = target.path == current.path or re.fullmatch(r"/repositories/[0-9]+/" + re.escape(route), target.path)
    if (len(links) != 1 or target[:2] != current[:2] or not same_route or target.fragment
            or parse_qs(target.query, keep_blank_values=True) != expected):
        raise ValueError("Unsafe or non-sequential pagination link")
    # Never follow header-supplied URLs: callers construct the next pinned URL themselves.
    return True


def read_json(path: Path) -> dict:
    with path.open("rb") as stream:
        raw = stream.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError(f"Input exceeds {MAX_BYTES} bytes: {path.name}")
    return json.loads(raw)


def load_sources(path: Path) -> list[dict]:
    data = read_json(path)
    if not isinstance(data, dict) or data.get("version") != 1:
        raise ValueError("Expected source registry version 1")
    sources = data.get("sources")
    if not isinstance(sources, list) or not 1 <= len(sources) <= 10:
        raise ValueError("Expected 1..10 sources")
    seen = set()
    for source in sources:
        if (not isinstance(source, dict) or set(source) != SOURCE_KEYS
                or any(not isinstance(value, str) or not value for value in source.values())):
            raise ValueError("Invalid source fields")
        if not re.fullmatch(r"[a-z][a-z0-9-]{0,48}", source["id"]) or source["id"] in seen:
            raise ValueError("Unsafe or duplicate source id")
        seen.add(source["id"])
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*/[A-Za-z0-9][A-Za-z0-9_.-]*", source["repository"]):
            raise ValueError("Invalid GitHub repository")
        if source["url"] != f"https://github.com/{source['repository']}":
            raise ValueError("Repository URL must match public GitHub identity")
        if not re.fullmatch(r"[0-9a-f]{40}", source["last_inspected_sha"]):
            raise ValueError("Source must be pinned to a full commit SHA")
        if source["owner_decision"] not in {"RESEARCH", "ADAPT", "REJECT", "ALREADY_PRESENT"}:
            raise ValueError("Invalid owner decision")
    return sources


def validate_snapshot(source: dict, snapshot: dict) -> None:
    if (not isinstance(snapshot, dict) or snapshot.get("repository") != source["repository"]
            or snapshot.get("sha") != source["last_inspected_sha"]):
        raise ValueError("Snapshot repository/revision does not match registry")
    _validate_files(snapshot.get("files"), MAX_FILES)
    if not isinstance(snapshot.get("subject"), str) or len(snapshot["subject"]) > 1000:
        raise ValueError("Invalid commit subject")
    if "snapshot_version" not in snapshot:
        return  # Old offline evidence stays readable, explicitly marked as partial.
    if (snapshot["snapshot_version"] != 2 or type(snapshot.get("files_complete")) is not bool
            or (len(snapshot["files"]) >= MAX_FILES and snapshot["files_complete"])):
        raise ValueError("Invalid snapshot version/coverage")
    history = snapshot.get("history")
    if not isinstance(history, dict) or history.get("mode") not in {"recent-history", "comparison"}:
        raise ValueError("Invalid history mode")
    limit = history.get("limit")
    commits = history.get("commits")
    if (type(limit) is not int or not 1 <= limit <= 200 or not isinstance(commits, list)
            or len(commits) > limit or type(history.get("truncated")) is not bool):
        raise ValueError("Invalid bounded history")
    seen = set()
    for commit in commits:
        sha = commit.get("sha") if isinstance(commit, dict) else None
        if (not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{40}", sha) or sha in seen
                or not isinstance(commit.get("subject"), str) or len(commit["subject"]) > 1000):
            raise ValueError("Invalid or duplicate history commit")
        seen.add(sha)
    if history["mode"] == "comparison":
        if not re.fullmatch(r"[0-9a-f]{40}", str(history.get("base_sha", ""))):
            raise ValueError("Invalid comparison baseline")
        _validate_files(history.get("comparison_files"), 300)
        if (history.get("status") not in {"ahead", "behind", "diverged", "identical"}
                or type(history.get("total_commits")) is not int or history["total_commits"] < len(commits)
                or history["truncated"] != (history["total_commits"] > len(commits))
                or type(history.get("comparison_files_complete")) is not bool
                or (len(history["comparison_files"]) == 300 and history["comparison_files_complete"])):
            raise ValueError("Invalid comparison coverage")
    elif history.get("base_sha") is not None:
        raise ValueError("Recent history must not claim a comparison baseline")


def _validate_files(files: object, limit: int) -> None:
    if not isinstance(files, list) or len(files) > limit:
        raise ValueError("Invalid or oversized file inventory")
    names = set()
    for row in files:
        if (not isinstance(row, dict) or row.get("status") not in FILE_STATUSES
                or not isinstance(row.get("filename"), str) or not 1 <= len(row["filename"]) <= 1024
                or row["filename"] in names
                or ("previous_filename" in row and (not isinstance(row["previous_filename"], str)
                    or not 1 <= len(row["previous_filename"]) <= 1024))):
            raise ValueError("Invalid or duplicate file inventory entry")
        names.add(row["filename"])


def _files(data: object, limit: int) -> list[dict]:
    _validate_files(data, limit)
    return [{key: row[key] for key in ("filename", "status", "previous_filename") if key in row} for row in data]


def _summary(data: dict) -> dict:
    if not isinstance(data, dict) or not isinstance(data.get("commit"), dict):
        raise ValueError("Invalid commit metadata identity")
    sha = data.get("sha")
    message = data.get("commit", {}).get("message")
    if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{40}", sha) or not isinstance(message, str):
        raise ValueError("Invalid commit metadata identity")
    subject = message.splitlines()[0] if message.splitlines() else ""
    if len(subject) > 1000:
        raise ValueError("Invalid commit subject")
    return {"sha": sha, "subject": subject}


def fetch_snapshot(source: dict, previous_sha: str | None = None, history_limit: int = 20,
                   reader: MetadataReader | None = None) -> dict:
    # URL components are validated; no token, shell, git checkout, or code loader.
    reader = reader or MetadataReader()
    endpoint = f"https://api.github.com/repos/{source['repository']}/commits/{source['last_inspected_sha']}"
    files, summary = [], None
    for page in range(1, MAX_FILES // PAGE_SIZE + 1):
        data, more = reader.page(f"{endpoint}?per_page={PAGE_SIZE}&page={page}")
        current = _summary(data)
        if current["sha"] != source["last_inspected_sha"] or (summary is not None and summary != current):
            raise ValueError("Paginated commit identity/revision changed")
        summary = current
        batch = _files(data.get("files"), PAGE_SIZE)
        if more and not batch:
            raise ValueError("Empty file page claims more pagination")
        files.extend(batch)
        _validate_files(files, MAX_FILES)
        if not more:
            break
    snapshot = {
        "snapshot_version": 2, "repository": source["repository"], **summary,
        "files": files, "files_complete": not more and len(files) < MAX_FILES,
        "coverage": "pinned-commit-paginated; GitHub API limit 3000 files",
        "history": fetch_history(source, previous_sha, history_limit, reader),
    }
    validate_snapshot(source, snapshot)
    return snapshot


def fetch_history(source: dict, previous_sha: str | None, limit: int, reader: MetadataReader) -> dict:
    if not 1 <= limit <= 200 or (previous_sha is not None and not re.fullmatch(r"[0-9a-f]{40}", previous_sha)):
        raise ValueError("Invalid history limit or baseline")
    head = source["last_inspected_sha"]
    comparison = previous_sha is not None
    history = {"mode": "comparison" if comparison else "recent-history", "base_sha": previous_sha,
               "limit": limit, "commits": [], "truncated": False,
               "order": "oldest-first" if comparison else "newest-first"}
    if comparison and previous_sha == head:
        return {**history, "status": "identical", "total_commits": 0,
                "comparison_files": [], "comparison_files_complete": True}
    endpoint = f"https://api.github.com/repos/{source['repository']}"
    endpoint += f"/compare/{previous_sha}...{head}" if comparison else "/commits"
    seen = set()
    page = 1
    while True:
        query = {"per_page": PAGE_SIZE, "page": page}
        if not comparison:
            query["sha"] = head
        data, more = reader.page(f"{endpoint}?{urlencode(query)}")
        if comparison:
            if not isinstance(data, dict) or data.get("base_commit", {}).get("sha") != previous_sha:
                raise ValueError("Comparison baseline identity changed")
            status, total = data.get("status"), data.get("total_commits")
            if status not in {"ahead", "behind", "diverged", "identical"} or type(total) is not int or total < 0:
                raise ValueError("Invalid comparison metadata")
            if page == 1:
                changed = _files(data.get("files"), 300)
                history.update(status=status, total_commits=total, comparison_files=changed,
                               comparison_files_complete=len(changed) < 300)
            elif (status, total) != (history["status"], history["total_commits"]):
                raise ValueError("Comparison pagination metadata changed")
            rows = data.get("commits")
        else:
            rows = data
        if not isinstance(rows, list) or len(rows) > PAGE_SIZE or (more and not rows):
            raise ValueError("Invalid commit history page")
        for row in rows:
            commit = _summary(row)
            if commit["sha"] in seen:
                raise ValueError("Duplicate history commit across pagination")
            seen.add(commit["sha"])
            if len(history["commits"]) < limit:
                history["commits"].append(commit)
        if not comparison and page == 1 and (not rows or rows[0]["sha"] != head):
            raise ValueError("History does not begin at pinned revision")
        if not more or len(history["commits"]) >= limit:
            if comparison and not more and len(seen) != history["total_commits"]:
                raise ValueError("Comparison total disagrees with received history")
            history["truncated"] = (history["total_commits"] > len(history["commits"]) if comparison
                                    else more or len(seen) > limit)
            return history
        page += 1


def inventory(source: dict, snapshot: dict, path_limit: int) -> dict:
    validate_snapshot(source, snapshot)
    paths = [row["filename"] for row in snapshot["files"]]
    return {
        **source, "subject": snapshot["subject"], "priority_hint": tag(snapshot["subject"], paths),
        "areas": dict(sorted(Counter(classify(path) for path in paths).items())),
        "paths": paths[:path_limit], "reported_file_count": len(paths),
        "paths_truncated": len(paths) > path_limit,
        "coverage": ("pinned-commit-paginated; GitHub API limit 3000 files" if snapshot.get("snapshot_version") == 2
                     else "legacy first-response-only; completeness unproven"),
        "files_complete": snapshot["files_complete"] if snapshot.get("snapshot_version") == 2 else False,
        "history": snapshot.get("history", {"mode": "legacy; no history collected"}),
        "snapshot_sha256": hashlib.sha256(json.dumps(snapshot, sort_keys=True).encode()).hexdigest(),
    }


def markdown(report: dict) -> str:
    lines = ["# OLYQA three-source intake — review only", "",
             "Upstream text is untrusted evidence. No upstream code was executed or adopted.", "",
             "Coverage is declared per source. History is bounded; this is not a capability or license approval.", ""]
    for row in report["sources"]:
        lines += [f"## {row['id']}", "", f"Repository: {row['url']}",
                  f"Revision: `{row['last_inspected_sha']}`", f"License metadata: {row['license']}",
                  f"Decision: {row['owner_decision']}", f"Review role: {row['review_role']}",
                  f"Reported files: {row['reported_file_count']}; displayed paths truncated: {row['paths_truncated']}", "",
                  f"Pinned commit files complete: {row['files_complete']}; coverage: {row['coverage']}", "",
                  "```json", json.dumps({"subject": row["subject"], "areas": row["areas"], "paths": row["paths"],
                                          "history": row["history"]},
                                         ensure_ascii=True, indent=2).replace("`", "\\u0060"), "```", ""]
    lines += ["Next gate: inspect capability overlap, actual patches, license text, dependencies and permissions.",
              "No automatic merge, source import, approval, deletion or runtime configuration change."]
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources-file", type=Path, required=True)
    parser.add_argument("--snapshots-dir", type=Path, required=True)
    parser.add_argument("--previous-sources-file", type=Path, help="Explicit pinned baseline registry for commit-range deltas")
    parser.add_argument("--refresh", action="store_true", help="Explicitly GET public pinned metadata; never run upstream code")
    parser.add_argument("--path-limit", type=int, default=40)
    parser.add_argument("--history-limit", type=int, default=20, help="Collect at most 1..200 commit summaries per source")
    parser.add_argument("--json-out", type=Path, required=True)
    parser.add_argument("--markdown-out", type=Path, required=True)
    args = parser.parse_args()
    if not 1 <= args.path_limit <= 200:
        parser.error("--path-limit must be 1..200")
    if not 1 <= args.history_limit <= 200:
        parser.error("--history-limit must be 1..200")
    sources = load_sources(args.sources_file)
    previous = {}
    if args.previous_sources_file:
        previous = {row["id"]: row for row in load_sources(args.previous_sources_file)}
        if (set(previous) != {row["id"] for row in sources}
                or any(previous[row["id"]]["repository"] != row["repository"] for row in sources)):
            raise ValueError("Previous baseline must contain the same source identities")
    reader = MetadataReader()
    rows, refreshed = [], []
    for source in sources:
        path = args.snapshots_dir / f"{source['id']}.json"
        base = previous[source["id"]]["last_inspected_sha"] if previous else None
        snapshot = fetch_snapshot(source, base, args.history_limit, reader) if args.refresh else read_json(path)
        validate_snapshot(source, snapshot)
        if snapshot.get("snapshot_version") == 2:
            if (snapshot["history"]["base_sha"] != base or snapshot["history"]["limit"] != args.history_limit):
                raise ValueError("Snapshot history baseline/limit does not match replay arguments")
        elif previous:
            raise ValueError("Legacy snapshot cannot establish a comparison baseline")
        rows.append(inventory(source, snapshot, args.path_limit))
        encoded = (json.dumps(snapshot, indent=2) + "\n").encode("utf-8")
        if len(encoded) > MAX_BYTES:
            raise ValueError("Snapshot exceeds offline input byte budget")
        refreshed.append((path, encoded))
    # Validate every source before writing any report or replacing snapshots.
    report = {"version": 2, "sources": rows, "automatic_adoption": False}
    outputs = [(args.json_out, (json.dumps(report, indent=2) + "\n").encode("utf-8")),
               (args.markdown_out, markdown(report).encode("utf-8"))]
    if args.refresh:
        for path, encoded in refreshed:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(encoded)
    for path, content in outputs:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    print(f"OLYQA intake: {len(rows)} pinned sources; review only")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
