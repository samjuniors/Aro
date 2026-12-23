"""OLYQA repository and GitHub release identity checks (standard library only).

These are safety gates, not a substitute for native installer acceptance.
The source manifests intentionally use 0.0.0 as a build-time placeholder;
the *published binaries* must carry the exact tag's version.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RELEASE_TAG = re.compile(r"^v(?P<version>\d+\.\d+\.\d+(?:-(?:beta|rc)\.\d+)?)$")
INSTALLER_SUFFIXES = (".exe", ".msix", ".msixbundle", ".dmg", ".zip", ".appimage", ".deb", ".rpm")


def audit_repository(root: Path = ROOT) -> list[str]:
    errors = []
    checks = {
        "README.md": ("OLYQA", "AroMain", "docs/RELEASING.md"),
        "INSTALL.md": ("setup-olyqa.ps1", "OLYQA"),
        "CONTRIBUTING.md": ("AroMain", "OLYQA"),
        ".github/CODEOWNERS": ("@samjuniors",),
        "SECURITY.md": ("samjuniors/Aro/security/advisories/new",),
    }
    for filename, expected in checks.items():
        path = root / filename
        if not path.is_file():
            errors.append(f"missing {filename}")
            continue
        content = path.read_text(encoding="utf-8-sig")
        for item in expected:
            if item not in content:
                errors.append(f"{filename} missing {item}")
    templates = root / ".github" / "ISSUE_TEMPLATE"
    for path in [root / ".github" / "CODEOWNERS", *templates.glob("*.yml")]:
        text = path.read_text(encoding="utf-8-sig") if path.is_file() else ""
        if "NousResearch/hermes-agent" in text or "security@nousresearch.com" in text:
            errors.append(f"upstream support/ownership link in {path.relative_to(root)}")
    try:
        manifest = json.loads((root / "package.json").read_text(encoding="utf-8-sig"))
        if manifest.get("name") != "aro-workspace":
            errors.append("root private npm workspace must identify as aro-workspace")
        if not manifest.get("private"):
            errors.append("root npm workspace must remain private")
    except (ValueError, OSError) as exc:
        errors.append(f"invalid package.json: {exc}")
    builder = (root / "apps/desktop/electron-builder.config.cjs").read_text(encoding="utf-8-sig")
    if "'samjuniors/Aro'" not in builder:
        errors.append("builder fallback must point to samjuniors/Aro")
    smoke = (root / ".github/workflows/desktop-bundle-smoke.yml").read_text(encoding="utf-8-sig")
    if "product=AroBundled" not in smoke:
        errors.append("desktop smoke must select AroBundled artifacts")
    return errors


def audit_release(tag: str, assets: list[str]) -> list[str]:
    errors: list[str] = []
    match = RELEASE_TAG.fullmatch(tag)
    if not match:
        return [f"unsupported release tag: {tag!r}"]
    version = match.group("version")
    if not assets:
        return ["release must contain at least one installer asset"]
    installers = []
    for original in assets:
        name = Path(original).name
        lower = name.lower()
        if "hermes" in lower or "nousresearch" in lower:
            errors.append(f"upstream-branded release asset: {name}")
        if lower.endswith(INSTALLER_SUFFIXES):
            installers.append(name)
            # OLYQA- is the Windows installer from 1.0; the Aro* prefixes cover earlier and non-NSIS assets.
            if not name.startswith(("OLYQA-", "Aro-", "AroBundled-", "AroLight-")):
                errors.append(f"unexpected release artifact identity: {name}")
            # Explicit delimiters prevent accepting 1.0.0-beta.20 for beta.2.
            if not re.search(r"(?<![\w.])" + re.escape(version) + r"(?![\w.])", name):
                errors.append(f"installer version does not match {tag}: {name}")
            if re.search(r"(?<!\d)0\.0\.0(?!\d)", name):
                errors.append(f"installer contains development placeholder 0.0.0: {name}")
    if not installers:
        errors.append("no installable OLYQA binary found in assets")
    if "-beta." in version or "-rc." in version:
        if any(Path(item).name.lower() == "latest.yml" for item in assets):
            errors.append("prerelease contains stable-channel latest.yml; inspect updater isolation")
    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("repo", help="verify OLYQA public repository identity")
    release = commands.add_parser("release", help="verify candidate/published artifact names")
    release.add_argument("--tag", help="release tag, e.g. v1.0.0-beta.2")
    release.add_argument("--asset", action="append", default=[], help="asset filename, repeated")
    release.add_argument("--event", type=Path, help="GitHub release event payload JSON")
    args = parser.parse_args(argv)
    if args.command == "repo":
        errors = audit_repository()
    else:
        tag, assets = args.tag, list(args.asset)
        if args.event:
            payload = json.loads(args.event.read_text(encoding="utf-8-sig"))
            published = payload.get("release", payload)
            event_tag = published.get("tag_name")
            if tag and event_tag and event_tag != tag:
                print("ERROR: tag conflicts with release event", file=sys.stderr)
                return 1
            tag = tag or event_tag
            assets.extend(row["name"] for row in published.get("assets", []))
        errors = audit_release(tag or "", assets)
    for error in errors:
        print("ERROR:", error, file=sys.stderr)
    if errors:
        return 1
    print("PASS: OLYQA", args.command, "identity checks")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
