# Maintainer operations

This document summarizes the public maintenance process for OLYQA. It contains no internal planning records.

## Issue triage

- Reproduce reported behavior on a supported platform and record the affected version.
- Prioritize security, data-loss, installation, and release-blocking defects ahead of cosmetic issues.
- Keep issue status aligned with verified implementation and test evidence.
- Use GitHub Security Advisories for vulnerability reports; do not request public disclosure of exploitable details.

## Upstream security review

- Review relevant upstream security advisories and dependency alerts on a regular cadence.
- Inspect each candidate change for compatibility with OLYQA-specific code and product identity.
- Adapt only the necessary fix, run affected tests, and submit it through a reviewed pull request.
- Never merge upstream changes automatically or bypass required checks.

## Releases

Follow the [release procedure](RELEASING.md). A release requires a reviewed source commit, passing CI, platform acceptance appropriate to the artifact, and verified installer metadata. Release notes describe only user-visible OLYQA changes.

## Documentation

- Keep user-facing documentation focused on supported product behavior.
- Verify links and commands when changing installation, configuration, or release guidance.
- Keep internal planning, research, handoffs, and review notes in private project storage rather than the public product repository.
