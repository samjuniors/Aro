"""OLYQA Desktop Skills Hub discovery and pre-install inspection.

Read-only backend for the direct-stdio desktop.  No FastAPI dependency, no
mandatory Nous service, and no installation or executable side effects.
Uses the same public source adapters and security scanner as the REST Hub.
"""
from __future__ import annotations

from pathlib import Path
from tempfile import TemporaryDirectory

_MAX_SCAN_FILES = 512
_MAX_SCAN_BYTES = 20 * 1024 * 1024
_MAX_PREVIEW_BYTES = 2 * 1024 * 1024

_SOURCE_LABELS = {
    "official": "Bundled optional skills",
    "hermes-index": "Configured index",
    "skills-sh": "skills.sh",
    "well-known": "Well-Known",
    "url": "Direct URL",
    "github": "GitHub",
    "clawhub": "ClawHub",
    "lobehub": "LobeHub",
    "browse-sh": "browse.sh",
}
_INDEX_COVERED = frozenset({"github", "skills-sh", "clawhub", "lobehub", "well-known"})
_TRUST_RANK = {"builtin": 2, "trusted": 1, "community": 0}


class SkillHubNotFound(LookupError):
    """A requested Hub identifier cannot be resolved to a skill bundle."""


def _metadata(meta) -> dict:
    return {
        "name": str(getattr(meta, "name", "") or ""),
        "description": str(getattr(meta, "description", "") or ""),
        "source": str(getattr(meta, "source", "") or ""),
        "identifier": str(getattr(meta, "identifier", "") or ""),
        "trust_level": str(getattr(meta, "trust_level", "community") or "community"),
        "repo": getattr(meta, "repo", None),
        "tags": list(getattr(meta, "tags", None) or []),
    }


def _installed() -> dict:
    """Use the currently scoped profile's hub lock, never another profile's."""
    from tools.skills_hub import HubLockFile, _lock_file

    result = {}
    for entry in HubLockFile(_lock_file()).list_installed():
        ident = entry.get("identifier")
        if isinstance(ident, str) and ident:
            result[ident] = {
                "name": entry.get("name"),
                "trust_level": entry.get("trust_level"),
                "scan_verdict": entry.get("scan_verdict"),
            }
    return result


def official_skills() -> dict:
    from tools.skills_hub_official import OptionalSkillSource

    installed = _installed()
    rows = []
    for meta in OptionalSkillSource().list_local():
        row = _metadata(meta)
        identifier = row["identifier"]
        rel = identifier.split("/", 1)[-1]
        row["category"] = rel.split("/", 1)[0] if "/" in rel else "general"
        row["installed"] = identifier in installed
        rows.append(row)
    return {"skills": rows}


def sources() -> dict:
    from tools.skills_hub_search import create_source_router

    adapters = create_source_router()
    rows = []
    featured = []
    index_available = False
    for src in adapters:
        sid = src.source_id()
        row = {"id": sid, "label": _SOURCE_LABELS.get(sid, sid)}
        if sid == "github":
            row["rate_limited"] = bool(getattr(src, "is_rate_limited", False))
        if sid == "hermes-index":
            index_available = bool(getattr(src, "is_available", False))
            row["available"] = index_available
            if index_available:
                try:
                    featured = [_metadata(m) for m in src.search("", limit=12)]
                except Exception:
                    featured = []
        rows.append(row)
    for row in rows:
        row["searchable"] = not (index_available and row["id"] in _INDEX_COVERED)
    return {
        "sources": rows,
        "index_available": index_available,
        "featured": featured,
        "installed": _installed(),
    }


def search(query: str, source: str = "all", limit: int = 20) -> dict:
    from tools.skills_hub_search import create_source_router, parallel_search_sources

    query = str(query or "").strip()
    if not query:
        return {"results": [], "source_counts": {}, "timed_out": [], "installed": {}}
    if len(query) > 512:
        raise ValueError("Skills search query exceeds 512 characters")
    limit = min(max(int(limit), 1), 50)
    raw, counts, timed_out = parallel_search_sources(
        create_source_router(), query=query, source_filter=str(source or "all"),
        overall_timeout=30,
    )
    deduped = {}
    for hit in raw:
        ident = str(getattr(hit, "identifier", "") or "")
        if not ident:
            continue
        previous = deduped.get(ident)
        if previous is None or _TRUST_RANK.get(hit.trust_level, 0) > _TRUST_RANK.get(previous.trust_level, 0):
            deduped[ident] = hit
    return {
        "results": [_metadata(m) for m in list(deduped.values())[:limit]],
        "source_counts": counts,
        "timed_out": timed_out,
        "installed": _installed(),
    }


def _resolve(identifier: str):
    """Resolve metadata + files from the SAME adapter, using SSRF-safe pooled GETs."""
    from aro_cli.skills_hub import _resolve_source_meta_and_bundle
    from tools.skills_hub import skills_hub_http_session
    from tools.skills_hub_search import create_source_router

    identifier = str(identifier or "").strip()
    if not identifier or len(identifier) > 2048:
        raise ValueError("A valid Hub identifier is required")
    with skills_hub_http_session():
        meta, bundle, _ = _resolve_source_meta_and_bundle(identifier, create_source_router())
    if not bundle:
        raise SkillHubNotFound(f"Skill not found: {identifier}")
    return meta, bundle


def preview(identifier: str) -> dict:
    meta, bundle = _resolve(identifier)
    files = {}
    for relative, content in (bundle.files or {}).items():
        if isinstance(content, bytes):
            try:
                content = content.decode("utf-8")
            except UnicodeDecodeError:
                content = "(binary file)"
        if not isinstance(content, str):
            raise ValueError("Hub bundle contains an unsupported file type")
        files[relative] = content
    skill_md = files.get("SKILL.md", "") or ""
    if len(skill_md.encode("utf-8")) > _MAX_PREVIEW_BYTES:
        raise ValueError("Skill document exceeds the preview size limit")
    item = _metadata(meta or bundle)
    item["identifier"] = item["identifier"] or str(identifier)
    item["skill_md"] = skill_md
    item["files"] = sorted(files.keys())
    return item


def scan(identifier: str) -> dict:
    """Security scan in a unique temporary quarantine, never install or execute."""
    from tools.skills_guard import scan_skill, should_allow_install
    from tools.skills_hub import _quarantine_dir, ensure_hub_dirs
    from tools.skills_hub_models import _validate_bundle_rel_path, _validate_skill_name

    meta, bundle = _resolve(identifier)
    files = bundle.files or {}
    if len(files) > _MAX_SCAN_FILES:
        raise ValueError("Too many files in Hub bundle for pre-install scan")
    validated = []
    total = 0
    for relative, content in files.items():
        rel = _validate_bundle_rel_path(relative)
        if not isinstance(content, (str, bytes)):
            raise ValueError("Hub bundle contains an unsupported file type")
        raw = content.encode("utf-8") if isinstance(content, str) else content
        total += len(raw)
        if total > _MAX_SCAN_BYTES:
            raise ValueError("Hub bundle exceeds the pre-install scan size limit")
        validated.append((rel, raw))

    ensure_hub_dirs()
    # Use a unique staging directory rather than quarantine_bundle's shared
    # <skill-name> directory: simultaneous previews/scans must not delete each
    # other's quarantined files, even across worker processes.
    with TemporaryDirectory(prefix="aro-desktop-scan-", dir=str(_quarantine_dir())) as tmp:
        root = Path(tmp) / _validate_skill_name(bundle.name)
        root.mkdir()
        for rel, raw in validated:
            path = root.joinpath(*rel.split("/"))
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(raw)
        scan_source = "official" if bundle.source == "official" else (
            getattr(bundle, "identifier", "") or getattr(meta, "identifier", "") or identifier
        )
        result = scan_skill(root, source=scan_source)

    allowed, reason = should_allow_install(result, force=False)
    findings = [{
        "severity": f.severity, "category": f.category, "file": f.file,
        "line": f.line, "description": f.description,
    } for f in result.findings]
    counts = {level: 0 for level in ("critical", "high", "medium", "low")}
    for f in result.findings:
        if f.severity in counts:
            counts[f.severity] += 1
    return {
        "name": result.skill_name,
        "identifier": identifier,
        "source": result.source,
        "trust_level": result.trust_level,
        "verdict": result.verdict,
        "summary": result.summary,
        "policy": "allow" if allowed is True else "ask" if allowed is None else "block",
        "policy_reason": reason,
        "findings": findings,
        "severity_counts": counts,
    }
